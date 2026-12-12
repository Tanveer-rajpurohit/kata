import { jsonLd } from "../lib/site";

/**
 * Plain answers to what people ask before buying. Also emitted as FAQPage
 * JSON-LD so search and answer engines can quote them directly.
 */
export const FAQ = [
  ["How does holding seats work?", "Tap Hold and the seats are yours for five minutes. Nobody else can book them while the timer runs. Confirm before it ends, or they go back on sale."],
  ["How many tickets can I buy?", "Up to ten per event, so more people get a fair chance at popular nights."],
  ["Can I cancel?", "Yes, up to 5 hours before the event starts, from My tickets. The seats go back on sale. Once your ticket has been scanned at the door it can't be cancelled."],
  ["Do I need an account to look around?", "No. Browse upcoming events freely. You only need an account to hold or book seats."],
] as const;

export function Faq() {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <section id="faq" aria-labelledby="faq-title" className="grid scroll-mt-24 gap-10 lg:grid-cols-[1fr_2fr]">
      <h2 id="faq-title" className="type-title">Good to know</h2>
      <div className="divide-y divide-line border-y border-line">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group py-2">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
              {q}
              <span aria-hidden className="text-2xl leading-none transition-transform duration-200 group-open:rotate-45">+</span>
            </summary>
            <p className="max-w-[60ch] pb-4 type-lead">{a}</p>
          </details>
        ))}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(data)} />
    </section>
  );
}
