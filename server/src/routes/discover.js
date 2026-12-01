import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { compatibility } from '../matching.js';
import { getListingByUser, relationBetween } from '../listings.js';
import { getMatchBetween, getUserById, isBlockedEitherWay, publicUser } from '../users.js';

const router = Router();

/**
 * Full profile + comparison. Only for people who could see it anyway: the viewer must have
 * finished setup, and either be matched with this person or be someone this person could be shown
 * to in Discover (same city, budgets overlap, gender preferences allow it, no dealbreaker either
 * way). Blocked (either way), suspended or unknown people all give the same 404, so ids can't be
 * used to probe who exists.
 */
router.get('/users/:id', requireAuth, (req, res) => {
  const otherId = Number(req.params.id);
  const me = getUserById(req.userId);
  const other = Number.isInteger(otherId) ? getUserById(otherId) : null;
  const notFound = () => res.status(404).json({ error: 'Profile not found' });
  if (!me?.onboarded || !other || !other.onboarded || other.suspended || otherId === me.id
    || isBlockedEitherWay(me.id, otherId)) {
    return notFound();
  }
  const match = getMatchBetween(me.id, otherId);
  const comp = compatibility(me, other);
  if (!match && !comp.eligible) return notFound();

  const listing = getListingByUser(otherId);
  res.json({
    user: publicUser(other, me.id),
    compatibility: comp,
    relation: relationBetween(me.id, otherId),
    listing: listing && (listing.status === 'active' || match) ? { id: listing.id, kind: listing.kind, title: listing.title } : null,
  });
});

export default router;
