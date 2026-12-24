import { Globe, GraduationCap, LayoutGrid } from "lucide-react";
import type { ComponentType } from "react";
import {
  FaDiscord,
  FaFacebookF,
  FaInstagram,
  FaLinkedinIn,
  FaRedditAlien,
  FaSnapchat,
  FaTelegram,
  FaThreads,
  FaTiktok,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  all: LayoutGrid,
  x: FaXTwitter,
  facebook: FaFacebookF,
  instagram: FaInstagram,
  youtube: FaYoutube,
  tiktok: FaTiktok,
  telegram: FaTelegram,
  linkedin: FaLinkedinIn,
  snapchat: FaSnapchat,
  threads: FaThreads,
  reddit: FaRedditAlien,
  discord: FaDiscord,
  whatsapp: FaWhatsapp,
  website: GraduationCap,
};

export function PlatformIcon({ platform }: { platform: string }) {
  const Icon = ICONS[platform] ?? Globe;
  return (
    <span aria-hidden className="inline-flex shrink-0">
      <Icon className="size-4" />
    </span>
  );
}
