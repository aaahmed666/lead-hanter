import { PlatformIcon } from "@/components/PlatformIcon";
import type { Provider } from "@/types/providers";

/** What they advertise, as it was found. */
export function ProviderPost({ provider }: { provider: Provider }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-1 text-soft">
        <PlatformIcon platform={provider.platform} />
      </span>
      <p dir="auto" className="line-clamp-4 min-w-0 flex-1 break-words">
        {provider.text}
      </p>
    </div>
  );
}
