/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommunityCatalogEntry, CommunityCatalogSubmission, CommunityDiscussion } from '../../domain/communityCatalog';
import {
  getCommunityCatalog,
  getDiscussion,
  getDiscussions,
  getPendingCatalogSubmissions,
} from '../../storage/communityCatalogRepository';
import { AdminReviewView } from './AdminReviewView';

vi.mock('../../storage/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../storage/communityCatalogRepository', () => ({
  adminDeleteCommunityDiscussion: vi.fn(),
  adminDeleteCommunityDiscussionReply: vi.fn(),
  adminDeleteCommunityEntry: vi.fn(),
  adminUpdateCommunityBean: vi.fn(),
  adminUpdateCommunityEntry: vi.fn(),
  adminUpdateCommunityMethod: vi.fn(),
  getCommunityCatalog: vi.fn().mockResolvedValue([]),
  getDiscussion: vi.fn().mockResolvedValue({ discussion: null, replies: [] }),
  getDiscussions: vi.fn().mockResolvedValue([]),
  getPendingCatalogSubmissions: vi.fn().mockResolvedValue([]),
  reviewCommunityCatalogSubmission: vi.fn(),
}));

afterEach(cleanup);

describe('AdminReviewView published content', () => {
  it('keeps pending submissions separate and lets admins filter published content by type', async () => {
    const user = userEvent.setup();
    const entries: CommunityCatalogEntry[] = [
      {
        id: 'bean-1',
        kind: 'coffee_bean',
        payload: { name: 'Ethiopia Guji' },
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'grinder-1',
        kind: 'grinder',
        payload: { brand: 'Example', model: 'Hand Grinder' },
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ];
    const submissions: CommunityCatalogSubmission[] = [{
      id: 'pending-1',
      submitted_by: 'user-1',
      kind: 'coffee_bean',
      target_entry_id: null,
      payload: { name: 'Pending Coffee' },
      status: 'pending',
      review_note: null,
      created_at: '2026-01-01T00:00:00.000Z',
      reviewed_at: null,
    }];
    const discussions: CommunityDiscussion[] = [{
      id: 'discussion-1',
      title: 'Water temperature tips',
      body: 'What temperature do you use?',
      created_by: 'user-1',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    }];

    vi.mocked(getCommunityCatalog).mockResolvedValue(entries);
    vi.mocked(getDiscussions).mockResolvedValue(discussions);
    vi.mocked(getPendingCatalogSubmissions).mockResolvedValue(submissions);
    vi.mocked(getDiscussion).mockResolvedValue({ discussion: discussions[0] ?? null, replies: [] });

    render(<AdminReviewView />);

    const publishedHeading = await screen.findByRole('heading', { name: /Published community entries/ });
    const publishedSection = publishedHeading.closest('details');
    expect(publishedSection).not.toHaveAttribute('open');
    expect(await screen.findByText('Pending Coffee')).toBeVisible();
    expect(screen.getByText('Pending Coffee').closest('details')).toBeNull();

    await user.click(publishedHeading);
    const contentType = screen.getByRole('combobox', { name: 'Published content type' });
    expect(contentType).toHaveValue('all');
    expect(within(contentType).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All',
      'Brew methods',
      'Coffee beans',
      'Grinders',
      'Recipes',
      'Discussions',
    ]);
    expect(await screen.findByText('Ethiopia Guji')).toBeVisible();
    expect(screen.getByText('Example Hand Grinder')).toBeVisible();
    expect(screen.getByText('Water temperature tips')).toBeVisible();

    await user.selectOptions(contentType, 'coffee_bean');
    expect(screen.getByText('Ethiopia Guji')).toBeVisible();
    expect(screen.queryByText('Example Hand Grinder')).not.toBeInTheDocument();
    expect(screen.queryByText('Water temperature tips')).not.toBeInTheDocument();

    await user.selectOptions(contentType, 'discussions');
    expect(screen.getByText('Water temperature tips')).toBeVisible();
    expect(screen.queryByText('Ethiopia Guji')).not.toBeInTheDocument();
    expect(screen.getByText('Pending Coffee')).toBeVisible();
  });
});
