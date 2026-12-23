import { useState } from "react";
import { MessageCircle } from "lucide-react";
import AIDrawer from "./AIDrawer";
import { C, F, T } from "@/lib/theme";

/**
 * The assistant, kept small: one button in the corner that opens the chat.
 * It used to be the main box on the home screen; the address search is the
 * main thing now, and questions are a help feature beside it.
 *
 * Sits above the phone tab bar (60px) and hides when printing a report.
 */
export default function AskButton({ currentPageName }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed right-4 z-30 flex items-center gap-2 px-4 shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 print:hidden bottom-[76px] md:bottom-6"
          style={{
            height: 44,
            background: C.surface,
            color: C.brand,
            border: `1px solid ${C.brandLine}`,
            borderRadius: 999,
            fontFamily: F.head,
            fontSize: T.small,
            fontWeight: 700,
          }}
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          Ask a question
        </button>
      )}
      <AIDrawer open={open} onClose={() => setOpen(false)} currentPageName={currentPageName} />
    </>
  );
}
