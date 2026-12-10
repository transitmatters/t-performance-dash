import { PageWrapper } from '../../common/layouts/PageWrapper';
import { GLOSSARY } from '../../common/constants/glossary';
import type { GlossaryEntry } from '../../common/constants/glossary';

const Entry = ({ entry }: { entry: GlossaryEntry }) => (
  <section
    id={entry.id}
    aria-labelledby={`${entry.id}-term`}
    // Clears the sticky mobile header when a link jumps here.
    className="scroll-mt-20 border-t py-5 first:border-t-0 first:pt-0 last:pb-0"
  >
    <h2 id={`${entry.id}-term`} className="text-base font-medium">
      {entry.term}
    </h2>
    <p className="mt-1 max-w-prose text-sm">{entry.summary}</p>
    {entry.details.some((detail) => !detail.label) && (
      <div className="mt-3 flex max-w-prose flex-col gap-2 text-sm text-muted-foreground">
        {entry.details
          .filter((detail) => !detail.label)
          .map((detail) => (
            <p key={detail.text}>{detail.text}</p>
          ))}
      </div>
    )}
    {entry.details.some((detail) => detail.label) && (
      <dl className="mt-3 grid max-w-prose gap-x-4 gap-y-2 text-sm text-muted-foreground sm:grid-cols-[8.5rem_1fr]">
        {entry.details
          .filter((detail) => detail.label)
          .map((detail) => (
            <div key={detail.label} className="contents">
              <dt className="font-medium text-foreground">{detail.label}</dt>
              <dd>{detail.text}</dd>
            </div>
          ))}
      </dl>
    )}
  </section>
);

export function Glossary() {
  return (
    <PageWrapper pageTitle="Glossary">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold">Glossary</h1>
          <p className="max-w-prose text-sm text-muted-foreground sm:text-base">
            What each measure on the dashboard means, and how TransitMatters calculates it.
          </p>
        </header>
        <nav aria-label="Terms">
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
            {GLOSSARY.map((entry) => (
              <li key={entry.id}>
                <a
                  href={`#${entry.id}`}
                  className="font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
                >
                  {entry.term}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="rounded-xl bg-card px-4 py-5 ring-1 ring-foreground/10 sm:px-6">
          {GLOSSARY.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </div>
      </div>
    </PageWrapper>
  );
}
