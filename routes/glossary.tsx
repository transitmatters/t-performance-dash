import { createFileRoute } from '@tanstack/react-router';
import { Layout } from '../common/layouts/layoutTypes';
import { Glossary } from '../modules/glossary/Glossary';

export const Route = createFileRoute('/glossary')({
  staticData: { layout: Layout.Landing },
  component: Glossary,
});
