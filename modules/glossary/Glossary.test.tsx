import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GLOSSARY, glossaryHref } from '../../common/constants/glossary';
import { METRICS } from '../home/config';
import { Glossary } from './Glossary';

const html = renderToStaticMarkup(<Glossary />);
const matches = (pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]);

describe('Glossary', () => {
  const ids = GLOSSARY.map((entry) => entry.id);

  it('links every term to its own section, in order', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(matches(/<a href="#([^"]+)"/g)).toEqual(ids);
    expect(matches(/<section id="([^"]+)"/g)).toEqual(ids);
  });

  it('shows every detail, with a heading for each labelled one', () => {
    const details = GLOSSARY.flatMap((entry) => entry.details);
    details.forEach((detail) => expect(html).toContain(detail.text));
    expect(matches(/<dt[^>]*>([^<]+)<\/dt>/g)).toEqual(
      details.flatMap((detail) => detail.label ?? [])
    );
  });

  it('has a section for every measure the home page links to', () => {
    Object.values(METRICS).forEach((metric) => {
      const anchor = glossaryHref(metric.glossary).split('#')[1];
      expect(html).toContain(`<section id="${anchor}"`);
    });
  });
});
