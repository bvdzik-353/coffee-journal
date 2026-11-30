/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Grinder } from '../../domain/types';
import type { SharedGrinder } from '../../domain/communityCatalog';
import { GrindersView } from './CatalogView';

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

function follows(node: HTMLElement, other: HTMLElement): boolean {
  return Boolean(node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('GrindersView layout', () => {
  it('shows community grinders, then your grinders, then the add form', () => {
    renderGrinders({ isCloudConfigured: true, isSignedIn: true });

    const community = screen.getByText('Community grinders');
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
