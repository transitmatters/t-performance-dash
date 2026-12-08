import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Link } from '../../common/components/general/Link';
import { usePageControls } from '../../common/hooks/usePageControls';
import { isBetaHost } from '../../common/utils/constants';
import { DONATE_LINK, FOOTER_LINKS } from './footerLinks';

/**
 * Utility links live here rather than in the sidebar, where they pushed lines below the fold.
 * Link colors go on inner spans: the global `a { color: inherit }` beats utilities on the link.
 */
export const SiteFooter = () => {
  // On phones, dashboard pages pin their controls to the bottom of the screen; clear them.
  const { visible: hasMobileControls } = usePageControls();

  return (
    <footer
      className={classNames(
        'flex flex-row flex-wrap items-center gap-x-4 gap-y-1 border-t border-stone-200 px-4 pt-3 text-xs text-stone-600 md:px-6 md:pb-3 dark:border-stone-800 dark:text-stone-400',
        hasMobileControls ? 'pb-24' : 'pb-3'
      )}
    >
      <ul className="flex flex-row flex-wrap gap-x-4 gap-y-1">
        {FOOTER_LINKS.map((link) => (
          <li key={link.name}>
            <Link href={link.href} className="group">
              <span className="group-hover:text-stone-900 group-hover:underline dark:group-hover:text-stone-100">
                {link.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="ml-auto flex flex-row flex-wrap items-center gap-x-4 gap-y-1">
        {isBetaHost() && <p>Beta: usage data collected via Datadog</p>}
        <Link
          href={DONATE_LINK.href}
          className="group/donate flex items-center rounded-md bg-tm-red px-3 py-1.5 font-semibold hover:bg-tm-red/85"
        >
          <span className="flex items-center gap-x-1.5 text-white">
            <FontAwesomeIcon
              icon={DONATE_LINK.icon}
              className="size-3 transition-transform duration-200 group-hover/donate:scale-125"
              aria-hidden
            />
            Donate
          </span>
        </Link>
      </div>
    </footer>
  );
};
