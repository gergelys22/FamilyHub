import { fireEvent, render, screen } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { SearchFilters } from '@/components/search-filter';

jest.mock('@/providers/theme-provider', () => ({
  useTheme: () => ({ isDark: false }),
}));

function pressFilter(label: string) {
  const button = screen.getByText(label).parent;
  if (!button) throw new Error(`Filter button not found for "${label}"`);
  fireEvent.press(button);
}

describe('<SearchFilters />', () => {
  it('adds a content category when its filter is pressed', async () => {
    const onChange = jest.fn();
    await render(
      <SearchFilters selected={['recipes']} onChange={onChange} />,
    );

    pressFilter('Emlékek');

    expect(onChange).toHaveBeenCalledWith(['recipes', 'memories']);
  });

  it('removes an already selected category without changing the other filters', async () => {
    const onChange = jest.fn();
    await render(
      <SearchFilters selected={['recipes', 'events']} onChange={onChange} />,
    );

    pressFilter('Receptek');

    expect(onChange).toHaveBeenCalledWith(['events']);
  });
});
