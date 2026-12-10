import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';
import {
  faBook,
  faCircleInfo,
  faCode,
  faComment,
  faHandshakeAngle,
  faHeart,
  faScaleBalanced,
} from '@fortawesome/free-solid-svg-icons';
import { BETA_FEEDBACK_URL, DONATE_URL, isBetaHost } from '../../common/utils/constants';

export interface FooterLink {
  name: string;
  href: string;
  /** For the command palette, which lists every footer link. */
  icon: IconDefinition;
  /** Other words people search for it by. */
  terms: string[];
}

export const FOOTER_LINKS: FooterLink[] = [
  {
    name: 'About',
    href: 'https://transitmatters.org/transitmatters-labs',
    icon: faCircleInfo,
    terms: ['transitmatters', 'labs'],
  },
  {
    name: 'Join us',
    href: 'https://transitmatters.org/join',
    icon: faHandshakeAngle,
    terms: ['volunteer', 'member', 'membership'],
  },
  {
    name: 'Send feedback',
    href: isBetaHost() ? BETA_FEEDBACK_URL : 'https://forms.gle/SKYtxgKSyCrYxM1v7',
    icon: faComment,
    terms: ['bug', 'report', 'contact'],
  },
  {
    name: 'Source code',
    href: 'https://github.com/transitmatters/t-performance-dash',
    icon: faCode,
    terms: ['github', 'code'],
  },
  {
    name: 'Glossary',
    href: '/glossary',
    icon: faBook,
    terms: ['definitions', 'methodology', 'how', 'measure', 'terms', 'headway', 'dropped'],
  },
  {
    name: 'Attributions',
    href: '/opensource',
    icon: faScaleBalanced,
    terms: ['open', 'source', 'opensource', 'licenses', 'credits'],
  },
];

/** Shown as its own button in the footer, after the other links. */
export const DONATE_LINK: FooterLink = {
  name: 'Donate',
  href: DONATE_URL,
  icon: faHeart,
  terms: ['support', 'give', 'contribute'],
};
