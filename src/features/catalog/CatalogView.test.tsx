/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CoffeeBean, Grinder } from '../../domain/types';
import type { SharedCoffeeBean, SharedGrinder } from '../../domain/communityCatalog';
import { BeansView, GrindersView } from './CatalogView';

afterEach(cleanup);

const grinder: Grinder = {
  id: 'grinder-1',
  name: '1Zpresso K-Ultra',
  brand: '1Zpresso',
  model: 'K-Ultra',
  type: 'hand',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const sharedGrinder: SharedGrinder = {
  id: 'shared-1',
  brand: '1Zpresso',
  model: 'K-Ultra',
  type: 'hand',
};

function renderGrinders(overrides: {
  grinders?: Grinder[];
  sharedGrinders?: SharedGrinder[];
  isCloudConfigured?: boolean;
  isSignedIn?: boolean;
  onSubmitGrinderToCommunity?: (grinder: Grinder) => Promise<void>;
  onRequestSignIn?: () => void;
} = {}) {
  render(
    <GrindersView
      coffees={[]}
      grinders={overrides.grinders ?? []}
      sharedGrinders={overrides.sharedGrinders ?? []}
      isCloudConfigured={overrides.isCloudConfigured ?? false}
      isSignedIn={overrides.isSignedIn ?? false}
      onSaveCoffee={vi.fn().mockResolvedValue(undefined)}
      onDeleteCoffee={vi.fn().mockResolvedValue(undefined)}
      onSaveGrinder={vi.fn().mockResolvedValue(undefined)}
      onDeleteGrinder={vi.fn().mockResolvedValue(undefined)}
      onSubmitGrinderToCommunity={overrides.onSubmitGrinderToCommunity}
      onRequestSignIn={overrides.onRequestSignIn}
    />
  );
}

function renderBeans(overrides: {
  coffees?: CoffeeBean[];
  sharedBeans?: SharedCoffeeBean[];
  isCloudConfigured?: boolean;
  isSignedIn?: boolean;
  onSaveCoffee?: (bean: CoffeeBean) => Promise<void>;
  onSubmitCoffeeToCommunity?: (bean: CoffeeBean) => Promise<void>;
  onRequestSignIn?: () => void;
} = {}) {
  render(
    <BeansView
      coffees={overrides.coffees ?? []}
      grinders={[]}
      sharedBeans={overrides.sharedBeans ?? []}
      isCloudConfigured={overrides.isCloudConfigured ?? false}
      isSignedIn={overrides.isSignedIn ?? false}
      onSaveCoffee={overrides.onSaveCoffee ?? vi.fn().mockResolvedValue(undefined)}
      onDeleteCoffee={vi.fn().mockResolvedValue(undefined)}
      onSaveGrinder={vi.fn().mockResolvedValue(undefined)}
      onDeleteGrinder={vi.fn().mockResolvedValue(undefined)}
      onSubmitCoffeeToCommunity={overrides.onSubmitCoffeeToCommunity}
      onRequestSignIn={overrides.onRequestSignIn}
    />
  );
}

function follows(node: HTMLElement, other: HTMLElement): boolean {
  return Boolean(node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
}

async function openBeanSection(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  const heading = screen.getByRole('heading', { name });
  const section = heading.closest('details');
  if (section && !section.open) await user.click(heading);
}

describe('GrindersView layout', () => {
  it('shows community grinders, then your grinders, then the add form', () => {
    renderGrinders({ isCloudConfigured: true, isSignedIn: true });

    const community = screen.getByText('Community Grinders');
    const yourGrinders = screen.getByText(/Your Grinders \(0\)/);
    const addGrinder = screen.getByText('Add Grinder');

    expect(follows(community, yourGrinders)).toBe(true);
    expect(follows(yourGrinders, addGrinder)).toBe(true);
  });

  it('hides community grinders for guests', () => {
    renderGrinders({ isCloudConfigured: true, isSignedIn: false });

    expect(screen.queryByText('Community grinders')).not.toBeInTheDocument();
    expect(screen.getByText(/Your Grinders \(0\)/)).toBeInTheDocument();
    expect(screen.getByText('Add Grinder')).toBeInTheDocument();
  });
});

describe('BeansView layout', () => {
  it('shows community beans, then saved beans, then add bean form', () => {
    const sharedBean: SharedCoffeeBean = {
      id: 'shared-bean-1',
      name: 'Ethiopia Guji',
      roaster: 'Sey Coffee',
    };
    renderBeans({
      coffees: [],
      sharedBeans: [sharedBean],
      isCloudConfigured: true,
      isSignedIn: true,
    });

    const community = screen.getByText('Community Beans');
    const savedBeans = screen.getByText(/Saved Beans \(0\)/);
    const addBean = screen.getByText('Add Coffee Bean');

    expect(follows(community, savedBeans)).toBe(true);
    expect(follows(savedBeans, addBean)).toBe(true);
    expect(community.closest('details')).not.toHaveAttribute('open');
    expect(savedBeans.closest('details')).not.toHaveAttribute('open');
    expect(addBean.closest('details')).not.toHaveAttribute('open');
  });

  it('hides community beans for guests', () => {
    renderBeans({
      isCloudConfigured: true,
      isSignedIn: false,
    });

    expect(screen.queryByText('Community Beans')).not.toBeInTheDocument();
    expect(screen.getByText(/Saved Beans \(0\)/)).toBeInTheDocument();
    expect(screen.getByText('Add Coffee Bean')).toBeInTheDocument();
  });
});

describe('GrindersView community submission', () => {
  it('offers a clickable sign-in action to guests', async () => {
    const user = userEvent.setup();
    const onRequestSignIn = vi.fn();
    renderGrinders({
      grinders: [grinder],
      isCloudConfigured: true,
      isSignedIn: false,
      onRequestSignIn,
    });

    await user.click(screen.getByRole('button', { name: /Sign in to submit/i }));

    expect(onRequestSignIn).toHaveBeenCalledTimes(1);
  });

  it('submits a grinder for review when signed in', async () => {
    const user = userEvent.setup();
    const onSubmitGrinderToCommunity = vi.fn().mockResolvedValue(undefined);
    renderGrinders({
      grinders: [grinder],
      isCloudConfigured: true,
      isSignedIn: true,
      onSubmitGrinderToCommunity,
    });

    await user.click(screen.getByRole('button', { name: /Submit 1Zpresso K-Ultra to community/i }));

    expect(onSubmitGrinderToCommunity).toHaveBeenCalledWith(grinder);
    expect(await screen.findByText(/submitted for community review/i)).toBeInTheDocument();
    expect(screen.getByText('Pending review')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit 1Zpresso K-Ultra to community/i })).toBeDisabled();
  });

  it('marks a grinder that already exists in the community catalog', () => {
    renderGrinders({
      grinders: [grinder],
      sharedGrinders: [sharedGrinder],
      isCloudConfigured: true,
      isSignedIn: true,
    });

    expect(screen.getByText('In Community')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit .* to community/i })).not.toBeInTheDocument();
  });
});

describe('BeansView form', () => {
  it('shows the new fields without Recommended Method or Continent', () => {
    renderBeans();

    expect(screen.getByText(/Coffee Name \*/)).toBeInTheDocument();
    expect(screen.getByText('Roaster *')).toBeInTheDocument();
    expect(screen.getByText('Roast Level *')).toBeInTheDocument();
    expect(screen.queryByText(/Process \*/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Country \*/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Variety 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Region 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Personal Notes')).toBeInTheDocument();
    expect(screen.getByLabelText('Coffee Link')).toHaveAttribute('type', 'url');
    expect(screen.queryByText(/Recommended Method/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Continent/i)).not.toBeInTheDocument();
    expect(follows(screen.getByLabelText('Country'), screen.getByLabelText('Region 1'))).toBe(true);
    expect(follows(screen.getByLabelText('Region 1'), screen.getByLabelText('Variety 1'))).toBe(true);
    expect(follows(screen.getByLabelText('Variety 1'), screen.getByText('Tasting Notes'))).toBe(true);
    expect(follows(screen.getByText('Tasting Notes'), screen.getByLabelText('Coffee Link'))).toBe(true);
    expect(follows(screen.getByLabelText('Coffee Link'), screen.getByText('Personal Notes'))).toBe(true);
  });

  it('allows choosing "-" from a field dropdown', async () => {
    const user = userEvent.setup();
    renderBeans();

    await openBeanSection(user, /Add Coffee Bean/);
    await user.click(screen.getByRole('button', { name: /Show Process options/i }));
    await user.click(screen.getByRole('option', { name: /Not specified/i }));

    expect(screen.getByLabelText('Process')).toHaveValue('-');
  });

  it('starts with two tasting notes, allows up to five, and removes down to two', async () => {
    const user = userEvent.setup();
    renderBeans();

    await openBeanSection(user, /Add Coffee Bean/);
    expect(screen.getAllByLabelText(/^Tasting note \d+$/)).toHaveLength(2);

    const addButton = screen.getByRole('button', { name: /Add note/i });
    await user.click(addButton);
    await user.click(addButton);
    await user.click(addButton);

    expect(screen.getAllByLabelText(/^Tasting note \d+$/)).toHaveLength(5);
    expect(addButton).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Remove tasting note 1/i }));
    expect(screen.getAllByLabelText(/^Tasting note \d+$/)).toHaveLength(4);

    await user.click(screen.getByRole('button', { name: /Remove tasting note 1/i }));
    await user.click(screen.getByRole('button', { name: /Remove tasting note 1/i }));
    expect(screen.getAllByLabelText(/^Tasting note \d+$/)).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Remove tasting note/i })).not.toBeInTheDocument();
  });

  it('allows up to five varieties and regions, then removes entries down to one', async () => {
    const user = userEvent.setup();
    renderBeans();

    await openBeanSection(user, /Add Coffee Bean/);
    const addVariety = screen.getByRole('button', { name: 'Add variety' });
    const addRegion = screen.getByRole('button', { name: 'Add region' });
    for (let index = 0; index < 4; index += 1) {
      await user.click(addVariety);
      await user.click(addRegion);
    }

    expect(screen.getAllByLabelText(/^Variety \d+$/)).toHaveLength(5);
    expect(screen.getAllByLabelText(/^Region \d+$/)).toHaveLength(5);
    expect(addVariety).toBeDisabled();
    expect(addRegion).toBeDisabled();

    for (let index = 0; index < 4; index += 1) {
      await user.click(screen.getByRole('button', { name: 'Remove variety 1' }));
      await user.click(screen.getByRole('button', { name: 'Remove region 1' }));
    }

    expect(screen.getAllByLabelText(/^Variety \d+$/)).toHaveLength(1);
    expect(screen.getAllByLabelText(/^Region \d+$/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Remove variety/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove region/ })).not.toBeInTheDocument();
  });

  it('offers a sign-in action to guests', async () => {
    const user = userEvent.setup();
    const onRequestSignIn = vi.fn();
    renderBeans({ isCloudConfigured: true, isSignedIn: false, onRequestSignIn });

    await openBeanSection(user, /Add Coffee Bean/);
    await user.click(screen.getByRole('button', { name: /Sign in to submit/i }));

    expect(onRequestSignIn).toHaveBeenCalledTimes(1);
  });

  it('validates required fields before submitting to the community', async () => {
    const user = userEvent.setup();
    const onSaveCoffee = vi.fn().mockResolvedValue(undefined);
    const onSubmitCoffeeToCommunity = vi.fn().mockResolvedValue(undefined);
    renderBeans({
      isCloudConfigured: true,
      isSignedIn: true,
      onSaveCoffee,
      onSubmitCoffeeToCommunity,
    });

    await openBeanSection(user, /Add Coffee Bean/);
    await user.type(screen.getByLabelText(/Coffee Name/), 'Ethiopia Guji');
    await user.click(screen.getByRole('button', { name: /Save & add to Community/i }));

    expect(onSaveCoffee).not.toHaveBeenCalled();
    expect(onSubmitCoffeeToCommunity).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/Roaster/);
    expect(screen.getByRole('alert')).toHaveTextContent(/Tasting Notes/);
  });

  it('saves locally and submits a complete bean to the community', async () => {
    const user = userEvent.setup();
    const onSaveCoffee = vi.fn().mockResolvedValue(undefined);
    const onSubmitCoffeeToCommunity = vi.fn().mockResolvedValue(undefined);
    renderBeans({
      isCloudConfigured: true,
      isSignedIn: true,
      onSaveCoffee,
      onSubmitCoffeeToCommunity,
    });

    await openBeanSection(user, /Add Coffee Bean/);
    await user.type(screen.getByLabelText(/Coffee Name/), 'Ethiopia Guji');
    await user.type(screen.getByLabelText(/Roaster/), 'Sey Coffee');
    await user.type(screen.getByLabelText('Process'), 'Washed');
    await user.type(screen.getByLabelText('Variety 1'), '74110');
    await user.click(screen.getByRole('button', { name: 'Add variety' }));
    await user.type(screen.getByLabelText('Variety 2'), 'Gesha');
    await user.type(screen.getByLabelText('Country'), 'Ethiopia');
    await user.type(screen.getByLabelText('Region 1'), 'Guji');
    await user.click(screen.getByRole('button', { name: 'Add region' }));
    await user.type(screen.getByLabelText('Region 2'), 'Sidama');
    await user.type(screen.getByLabelText('Tasting note 1'), 'jasmine');
    await user.type(screen.getByLabelText('Personal Notes'), 'Private note');
    await user.click(screen.getByRole('button', { name: /Save & add to Community/i }));

    await waitFor(() => expect(onSubmitCoffeeToCommunity).toHaveBeenCalledTimes(1));
    expect(onSaveCoffee).toHaveBeenCalledTimes(1);

    const savedBean = onSaveCoffee.mock.calls[0][0] as CoffeeBean;
    expect(savedBean).toMatchObject({
      name: 'Ethiopia Guji',
      roaster: 'Sey Coffee',
      roastLevel: 'light',
      process: 'Washed',
      variety: ['74110', 'Gesha'],
      country: 'Ethiopia',
      region: ['Guji', 'Sidama'],
      tastingNotes: ['jasmine'],
      personalNotes: 'Private note',
    });
    expect(onSubmitCoffeeToCommunity).toHaveBeenCalledWith(savedBean);
    expect(await screen.findByText(/submitted for community review/i)).toBeInTheDocument();
  });

  it('edits a saved bean locally without updating community', async () => {
    const user = userEvent.setup();
    const onSaveCoffee = vi.fn().mockResolvedValue(undefined);
    const onSubmitCoffeeToCommunity = vi.fn().mockResolvedValue(undefined);
    const sampleBean: CoffeeBean = {
      id: 'bean-1',
      name: 'Ethiopia Guji',
      roaster: 'Sey Coffee',
      roastLevel: 'light',
      process: 'Washed',
      variety: ['74110', 'Heirloom'],
      country: 'Ethiopia',
      region: ['Guji', 'Sidama'],
      sourceUrl: 'https://example.com/coffee',
      tastingNotes: ['jasmine', 'peach'],
      personalNotes: 'Buy again',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    renderBeans({
      coffees: [sampleBean],
      isCloudConfigured: true,
      isSignedIn: true,
      onSaveCoffee,
      onSubmitCoffeeToCommunity,
    });

    await openBeanSection(user, /Saved Beans/);
    await user.click(screen.getByRole('button', { name: 'Edit Ethiopia Guji' }));

    expect(screen.getByText('Edit Coffee Bean')).toBeInTheDocument();
    expect(screen.getByLabelText(/Coffee Name/)).toHaveValue('Ethiopia Guji');
    expect(screen.getByLabelText(/Roaster/)).toHaveValue('Sey Coffee');
    expect(screen.getByLabelText(/Roast Level/)).toHaveValue('light');
    expect(screen.getByLabelText('Process')).toHaveValue('Washed');
    expect(screen.getByLabelText('Variety 1')).toHaveValue('74110');
    expect(screen.getByLabelText('Variety 2')).toHaveValue('Heirloom');
    expect(screen.getByLabelText('Country')).toHaveValue('Ethiopia');
    expect(screen.getByLabelText('Region 1')).toHaveValue('Guji');
    expect(screen.getByLabelText('Region 2')).toHaveValue('Sidama');
    expect(screen.getByLabelText('Coffee Link')).toHaveValue('https://example.com/coffee');
    expect(screen.getByLabelText('Tasting note 1')).toHaveValue('jasmine');
    expect(screen.getByLabelText('Tasting note 2')).toHaveValue('peach');
    expect(screen.getByLabelText('Personal Notes')).toHaveValue('Buy again');
    expect(screen.queryByRole('button', { name: /Save & add to Community/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign in to submit/i })).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText(/Coffee Name/));
    await user.type(screen.getByLabelText(/Coffee Name/), 'Ethiopia Supremo');
    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    await waitFor(() => expect(onSaveCoffee).toHaveBeenCalledTimes(1));
    expect(onSaveCoffee).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'bean-1',
        createdAt: '2026-01-01T00:00:00.000Z',
        name: 'Ethiopia Supremo',
        roaster: 'Sey Coffee',
        region: ['Guji', 'Sidama'],
        tastingNotes: ['jasmine', 'peach'],
        personalNotes: 'Buy again',
      })
    );
    expect(onSubmitCoffeeToCommunity).not.toHaveBeenCalled();
    expect(await screen.findByText(/Coffee bean updated/i)).toBeInTheDocument();
  });

  it('cancels editing and returns to add mode', async () => {
    const user = userEvent.setup();
    const sampleBean: CoffeeBean = {
      id: 'bean-1',
      name: 'Ethiopia Guji',
      tastingNotes: [],
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    renderBeans({ coffees: [sampleBean] });

    await openBeanSection(user, /Saved Beans/);
    await user.click(screen.getByRole('button', { name: 'Edit Ethiopia Guji' }));
    expect(screen.getByText('Edit Coffee Bean')).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^Tasting note \d+$/)).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /Cancel/i }));

    expect(screen.getByText('Add Coffee Bean')).toBeInTheDocument();
    expect(screen.getByLabelText(/Coffee Name/)).toHaveValue('');
  });
});
