// يعمل عبر: osascript -l JavaScript alarm.js <رقم عملية Chrome أو 0>
// إطار ورسالة فوق كل البرامج، حتى ملء الشاشة، مع صوت. لا يحتاج أذونات، ولا يمنع النقر على ما تحته.
ObjC.import("AppKit");
ObjC.import("CoreGraphics");

const CALLS_LOUD = 12; // أول 12 ثانية متواصلة، وبعدها تذكير كل 8 ثوان
const REMIND_EVERY = 8;
const HALF = 0.5;
const SEEN_AFTER = 1.5; // النافذة أمامك هذه المدة قبل أن تُحسب حركتك ردًا، لا كتابة في برنامج آخر
const JUST_NOW = 0.6;
const STILL_WORKING = 10;
const ANY_INPUT = 0xffffffff;

function bringToFront(pid) {
  const app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid);
  if (!app.isNil()) app.activateWithOptions(3);
}

function flashWindow(screen) {
  const window = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(screen.frame, 0, 2, false);
  window.setLevel(1000);
  window.setCollectionBehavior((1 << 0) | (1 << 4) | (1 << 8));
  window.setIgnoresMouseEvents(true);
  window.setOpaque(false);
  window.setBackgroundColor($.NSColor.colorWithSRGBRedGreenBlueAlpha(1, 0.6, 0.1, 0.55));
  const { width, height } = screen.frame.size;
  const label = $.NSTextField.labelWithString("البحث ينتظرك: حل CAPTCHA في نافذة Chrome");
  label.setFont($.NSFont.boldSystemFontOfSize(48));
  label.setTextColor($.NSColor.blackColor);
  label.setAlignment(1);
  label.setFrame($.NSMakeRect(0, height / 2 - 40, width, 80));
  window.contentView.addSubview(label);
  window.setAlphaValue(0);
  window.orderFrontRegardless;
  return window;
}

function wait(seconds) {
  $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(seconds));
}

/** يسكت نهائيًا عند أول حركة ماوس أو كيبورد ونافذة البحث أمامك: وصلت، فلا داعي للإزعاج أثناء الحل. */
function callUser(machine) {
  if (machine.isBrowserInFront() && machine.idleSeconds() < STILL_WORKING) {
    machine.play();
    machine.wait(2); // حتى يكتمل الصوت
    return;
  }
  machine.bringToFront();
  let inFront = 0;
  // ومضة واحدة في الثانية: أسرع من ذلك قد يضر من لديه حساسية للضوء
  for (let half = 0; ; half++) {
    const second = Math.floor(half / 2);
    const isStart = half % 2 === 0;
    const loud = second < CALLS_LOUD;
    if (isStart && (loud || second % REMIND_EVERY === 0)) machine.play();
    machine.show(isStart && loud ? 1 : 0);
    machine.wait(HALF);
    if (half === 5) machine.bringToFront();
    inFront = machine.isBrowserInFront() ? inFront + HALF : 0;
    if (inFront >= SEEN_AFTER && machine.idleSeconds() < JUST_NOW) return;
  }
}

function run(argv) {
  const pid = Number(argv[0]) || 0;
  $.NSApplication.sharedApplication.setActivationPolicy(1);
  const windows = ObjC.unwrap($.NSScreen.screens).map(flashWindow);
  const sound = $.NSSound.soundNamed("Sosumi");
  callUser({
    isBrowserInFront: () => {
      const app = $.NSWorkspace.sharedWorkspace.frontmostApplication;
      return pid > 0 && !app.isNil() && app.processIdentifier === pid;
    },
    // وقت آخر حركة فقط؛ لا يقرأ ما تكتبه
    idleSeconds: () => $.CGEventSourceSecondsSinceLastEventType(1, ANY_INPUT),
    bringToFront: () => bringToFront(pid),
    show: (alpha) => windows.forEach((window) => window.setAlphaValue(alpha)),
    play: () => {
      sound.stop;
      sound.play;
    },
    wait,
  });
}
