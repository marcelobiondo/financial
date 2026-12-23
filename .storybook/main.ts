import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../src/design-system/stories/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs'],
  framework: { name: '@storybook/react-vite', options: {} },
  staticDirs: ['../public'],
  // Use relative assets so the static catalog can live under /storybook/.
  async viteFinal(config) {
    return { ...config, base: './' };
  },
};
export default config;
