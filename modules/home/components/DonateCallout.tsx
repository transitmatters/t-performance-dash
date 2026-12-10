import { faHeart } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { DONATE_URL } from '../../../common/utils/constants';

export const DonateCallout = () => (
  <section
    aria-labelledby="donate-title"
    className="flex flex-col gap-4 rounded-md bg-tm-red px-6 py-6 text-white sm:flex-row sm:items-center sm:justify-between sm:px-8"
  >
    <div className="flex max-w-2xl flex-col gap-2">
      <h2 id="donate-title" className="text-2xl font-bold">
        Keep the data flowing
      </h2>
      <p className="max-w-[60ch] text-sm text-white/85 sm:text-base">
        TransitMatters is a nonprofit fighting for better public transit in Boston and beyond.
        Volunteers build this dashboard, and your donation keeps it running.
      </p>
    </div>
    <a
      href={DONATE_URL}
      className="group/donate inline-flex shrink-0 items-center justify-center rounded-lg bg-white px-5 py-3 text-base font-semibold transition-colors hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent focus-visible:outline-none"
    >
      {/* Colored on the span: the global `a { color: inherit }` beats utility classes on links. */}
      <span className="inline-flex items-center gap-2 text-tm-red">
        <FontAwesomeIcon
          icon={faHeart}
          className="size-5 transition-transform duration-200 group-hover/donate:scale-125"
          aria-hidden
        />
        Donate to TransitMatters
      </span>
    </a>
  </section>
);
