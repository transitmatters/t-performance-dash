import type { OssPackage } from './packages';

export const MASSDOT_LICENSE_URL =
  'https://cdn.mbta.com/sites/default/files/2023-08/mbta-massdot-develop-license-agreement.pdf';

export interface DataSource {
  name: string;
  /** Left out when the source has no public landing page. */
  url?: string;
  description: string;
}

export const MBTA_DATA_SOURCES: DataSource[] = [
  {
    name: 'MBTA V3 API',
    url: 'https://www.mbta.com/developers/v3-api',
    description:
      'Live alerts, elevators and escalators, station details, and today’s train and bus movements, which TransitMatters records as they happen.',
  },
  {
    name: 'GTFS schedules',
    url: 'https://www.mbta.com/developers/gtfs',
    description:
      'Current and archived schedules, for scheduled service, benchmarks, and bus routes and stops.',
  },
  {
    name: 'LAMP performance data',
    url: 'https://performancedata.mbta.com/',
    description: 'Recent subway and bus trip events, the alert history, and bus route shapes.',
  },
  {
    name: 'MBTA Open Data Portal',
    url: 'https://mbta-massdot.opendata.arcgis.com/',
    description:
      'Historical arrival and departure times, ridership, reliability, prediction accuracy, speed restrictions, and distances between stations.',
  },
  {
    name: 'MBTA public ridership files',
    description: 'Subway gate validations and weekly bus ridership.',
  },
];

const mitLicense = (year: number) => `MIT License

Copyright (c) ${year} Massachusetts Bay Transportation Authority

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const MBTA_AUTHOR = 'Massachusetts Bay Transportation Authority';

/** The MBTA's own open source behind the data above: LAMP builds the performance data, and api serves V3. */
export const MBTA_OPEN_SOURCE: OssPackage[] = [
  {
    name: 'mbta/lamp',
    version: '',
    license: 'MIT',
    author: MBTA_AUTHOR,
    url: 'https://github.com/mbta/lamp',
    licenseText: mitLicense(2022),
    direct: true,
  },
  {
    name: 'mbta/api',
    version: '',
    license: 'MIT',
    author: MBTA_AUTHOR,
    url: 'https://github.com/mbta/api',
    licenseText: mitLicense(2018),
    direct: true,
  },
];
