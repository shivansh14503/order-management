import { MessageCircle } from "lucide-react";
import { whatsappLink } from "@/lib/links";

export function WhatsAppButton({ text = "Hi! I'd like to know about SnoBite custom label orders." }) {
  return (
    <a
      href={whatsappLink(text)}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with SnoBite on WhatsApp"
      className="fixed bottom-6 right-6 z-40 grid size-14 place-items-center rounded-full bg-[#25d366] text-white shadow-lg transition-transform hover:scale-105"
    >
      <MessageCircle className="size-7" aria-hidden />
    </a>
  );
}
