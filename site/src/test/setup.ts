import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);

// jsdom has no pointer capture, which the toasts use when pressed. Server tests have no DOM at all.
if (typeof HTMLElement !== "undefined") HTMLElement.prototype.setPointerCapture ??= () => undefined;
