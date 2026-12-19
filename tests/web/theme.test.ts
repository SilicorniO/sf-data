import { describe, expect, it } from 'vitest';
// @ts-ignore -- plain ES module from the browser UI, no type declarations
import { buildConfiguration, generateYaml } from '../../web/src/yaml.js';
// @ts-ignore -- plain ES module from the browser UI, no type declarations
import { defaultState } from '../../web/src/state.js';

function stateWithTheme(theme: string) {
  const state = defaultState();
  state.appConfiguration.theme = theme;
  return state;
}

describe('appConfiguration.theme serialization', () => {
  it('omits the theme when it follows the system setting', () => {
    const configuration = buildConfiguration(stateWithTheme(''));
    expect(configuration.appConfiguration).not.toHaveProperty('theme');
    expect(generateYaml(stateWithTheme('')).yaml).not.toContain('theme');
  });

  it.each(['light', 'dark'])('writes the %s theme', theme => {
    expect(buildConfiguration(stateWithTheme(theme)).appConfiguration.theme).toBe(theme);
    const result = generateYaml(stateWithTheme(theme));
    expect(result.valid).toBe(true);
    expect(result.yaml).toContain(`theme: ${theme}`);
  });

  it('ignores an unknown theme value', () => {
    expect(buildConfiguration(stateWithTheme('blue')).appConfiguration).not.toHaveProperty('theme');
  });
});
