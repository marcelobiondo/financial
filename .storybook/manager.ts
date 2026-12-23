import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';

addons.setConfig({
  theme: create({
    base: 'dark',
    brandTitle: 'Financial · Design System',
    brandUrl: '/',
    colorPrimary: '#ffd65b',
    colorSecondary: '#ffd65b',
  }),
});
