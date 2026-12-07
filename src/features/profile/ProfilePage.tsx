import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLocationKey } from '../../app/navigation';
import { UserAvatar } from '../../components/account/UserAvatar';
import { useIdentity } from '../../platform/identity/IdentityProvider';
import { getPublicProfile, setProfileFollow, type PublicProfile } from '../../platform/identity/identity-client';
import './profile-page.css';

type ProfileSurface = 'games' | 'treasuries';
type GameFilter = 'finished' | 'waiting' | 'live';
type TreasuryFilter = 'active' | 'finished' | 'all';
type OwnerPanel = 'content' | 'edit' | 'settings';

function shortenAddress(address: string): string {
  return address.length > 18 ? `${address.slice(0, 9)}…${address.slice(-7)}` : address;
}

function profileUrl(userId: string): string {
  const url = new URL('/profile', window.location.origin);
  url.searchParams.set('user', userId);
  return url.toString();
}

export function ProfilePage() {
  const locationKey = useLocationKey();
  const { status, isAuthenticated, user, error: identityError, refreshSession, updateProfile } = useIdentity();
  const requestedUserId = useMemo(() => {
    const queryStart = locationKey.indexOf('?');
    if (queryStart < 0) return null;
    const query = locationKey.slice(queryStart + 1).split('#', 1)[0];
    return new URLSearchParams(query).get('user');
  }, [locationKey]);
  const isOwner = !requestedUserId || requestedUserId === user?.id;
  const profileUserId = isOwner ? user?.id : requestedUserId;

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [followPending, setFollowPending] = useState(false);
  const [ownerPanel, setOwnerPanel] = useState<OwnerPanel>('content');
  const [surface, setSurface] = useState<ProfileSurface>('games');
  const [gameFilter, setGameFilter] = useState<GameFilter>('finished');
  const [treasuryFilter, setTreasuryFilter] = useState<TreasuryFilter>('active');
  const [username, setUsername] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [bio, setBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!profileUserId || !isAuthenticated) {
      setProfile(null);
      setProfileLoading(false);
      setProfileError(null);
      return;
    }

    const controller = new AbortController();
    setProfileLoading(true);
    setProfileError(null);
    getPublicProfile(profileUserId, controller.signal)
      .then(({ profile: nextProfile }) => {
        if (!controller.signal.aborted) setProfile(nextProfile);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setProfile(null);
        setProfileError(error instanceof Error ? error.message : 'This profile could not be loaded.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setProfileLoading(false);
      });

    return () => controller.abort();
  }, [profileUserId, isAuthenticated]);

  useEffect(() => {
    setUsername(user?.username ?? '');
    setAvatarUrl(user?.avatarUrl ?? '');
    setBio(user?.bio ?? '');
    setWebsiteUrl(user?.websiteUrl ?? '');
  }, [user?.id, user?.username, user?.avatarUrl, user?.bio, user?.websiteUrl]);

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || !isAuthenticated || saving) return;

    setSaving(true);
    setSaved(false);
    setFormError(null);
    try {
      await updateProfile({
        username: username.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
        bio: bio.trim() || null,
        websiteUrl: websiteUrl.trim() || null,
      });
      if (user?.id) {
        const response = await getPublicProfile(user.id);
        setProfile(response.profile);
      }
      setSaved(true);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleFollowToggle() {
    if (!profile || !isAuthenticated || isOwner || followPending) return;
    setFollowPending(true);
    setProfileError(null);
    try {
      const response = await setProfileFollow(profile.id, !profile.isFollowing);
      setProfile(response.profile);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'The follow action could not be completed.');
    } finally {
      setFollowPending(false);
    }
  }

  async function copyProfileLink() {
    if (!user?.id) return;
    try {
      await navigator.clipboard.writeText(profileUrl(user.id));
      setNotice('Profile link copied.');
    } catch {
      setNotice('Clipboard access is unavailable in this browser.');
    }
  }

  const displayName = profile?.username || (isOwner && user ? shortenAddress(user.walletAddress) : 'Maze Player');
  const avatarSeed = profile?.id || user?.id || 'maze-profile';
  const avatarImage = profile?.avatarUrl ?? (isOwner ? user?.avatarUrl : null);
  const activeFilterLabel = surface === 'games' ? gameFilter : treasuryFilter;
  const emptyTitle = surface === 'games'
    ? `No ${gameFilter} maze games yet`
    : treasuryFilter === 'all' ? 'No Treasury activity yet' : `No ${treasuryFilter} Treasuries yet`;
  const emptyDescription = surface === 'games'
    ? isOwner ? 'Mazes you play or publish will appear here.' : 'This profile has not published any maze games in this category.'
    : isOwner ? 'Your Maze Treasury posts and positions will appear here.' : 'This profile has no Treasury posts in this category.';

  return (
    <section className="route-view profile-page" data-profile-screen={isOwner && ownerPanel !== 'content' ? ownerPanel : undefined} aria-label={isOwner && ownerPanel !== 'content' ? (ownerPanel === 'edit' ? 'Edit profile' : 'Profile settings') : `${displayName} profile`}>
      {status === 'checking' || profileLoading ? (
        <section className="profile-state" role="status">
          <span className="profile-state-mark" aria-hidden="true">M</span>
          <span>Loading profile…</span>
        </section>
      ) : null}

      {status === 'error' ? (
        <section className="profile-state profile-state--error" role="alert">
          <strong>Account service unavailable</strong>
          <span>{identityError || 'The current account session could not be checked.'}</span>
          <button className="profile-button profile-button--quiet" type="button" onClick={() => { void refreshSession().catch(() => undefined); }}>Try again</button>
        </section>
      ) : null}

      {!profileLoading && !profile && profileError ? (
        <section className="profile-state profile-state--error" role="alert">
          <strong>Profile unavailable</strong>
          <span>{profileError}</span>
        </section>
      ) : null}

      {profile && !profileLoading ? (
        isOwner && ownerPanel !== 'content' ? (
          <section className={`profile-tool-screen profile-tool-screen--${ownerPanel}`} aria-label={ownerPanel === 'edit' ? 'Edit profile' : 'Profile settings'}>
            {ownerPanel === 'edit' ? (
              <>
                <div className="profile-panel-heading">
                  <h1 id="profile-edit-heading">Edit profile</h1>
                  <button className="profile-text-button" type="button" aria-label="Back to profile" onClick={() => setOwnerPanel('content')}>×</button>
                </div>
                {profileError ? <p className="profile-inline-error" role="alert">{profileError}</p> : null}
                <form className="profile-edit-form" onSubmit={handleProfileSave}>
                  <label className="profile-field"><span>Username</span><input type="text" name="username" value={username} onChange={(event) => { setUsername(event.target.value); setSaved(false); }} minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{5,21}" autoComplete="nickname" placeholder="Mell_Evans" /><small>5–21 characters · Letters, numbers and underscores.</small></label>
                  <label className="profile-field"><span>Bio</span><textarea name="bio" value={bio} onChange={(event) => { setBio(event.target.value); setSaved(false); }} maxLength={160} rows={3} placeholder="Tagline about what you do or like" /><small>{bio.length}/180</small></label>
                  <label className="profile-field"><span>Website</span><input type="url" name="websiteUrl" value={websiteUrl} onChange={(event) => { setWebsiteUrl(event.target.value); setSaved(false); }} maxLength={2048} placeholder="https://example.fun" /></label>
                  <label className="profile-field"><span>Avatar image URL</span><input type="url" name="avatarUrl" value={avatarUrl} onChange={(event) => { setAvatarUrl(event.target.value); setSaved(false); }} maxLength={2048} placeholder="https://example.com/avatar.png" /><small>Use a public HTTPS image URL.</small></label>
                  {formError ? <p className="profile-form-message is-error" role="alert">{formError}</p> : null}
                  {saved ? <p className="profile-form-message is-success" role="status">Profile saved.</p> : null}
                  <div className="profile-form-actions"><button className="profile-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button><span>Wallet ownership verified</span></div>
                </form>
              </>
            ) : (
              <>
                <div className="profile-panel-heading">
                  <h1 id="profile-settings-heading">Settings</h1>
                  <button className="profile-text-button" type="button" aria-label="Back to profile" onClick={() => setOwnerPanel('content')}>×</button>
                </div>
                {notice ? <p className="profile-inline-notice" role="status">{notice}</p> : null}
                <div className="profile-settings-list">
                  <div className="profile-setting-row"><div><strong>Profile link</strong><span>Share your public MAZE profile.</span></div><button className="profile-button profile-button--small" type="button" onClick={() => { void copyProfileLink(); }}>Copy link</button></div>
                  <div className="profile-setting-row"><div><strong>Connected wallet</strong><span>{shortenAddress(user?.walletAddress ?? '')}</span></div><span className="profile-setting-status">Verified</span></div>
                  <div className="profile-setting-row"><div><strong>Profile visibility</strong><span>Your profile is available to signed-in MAZE members.</span></div><span className="profile-setting-status">Members</span></div>
                </div>
              </>
            )}
          </section>
        ) : (
          <>
            <header className="profile-heading-card">
              <div className="profile-identity-block">
                <div className="profile-avatar-frame">
                  <UserAvatar seed={avatarSeed} imageUrl={avatarImage} size="large" label={`${displayName} avatar`} />
                </div>
                <div className="profile-identity-copy">
                  <h1>{displayName}</h1>
                  {profile.bio ? <p className="profile-bio">{profile.bio}</p> : null}
                  {profile.websiteUrl ? (
                    <a className="profile-website" href={profile.websiteUrl} target="_blank" rel="noopener noreferrer">{profile.websiteUrl.replace(/^https:\/\//, '')}</a>
                  ) : null}
                </div>
              </div>

              <div className="profile-stat-list" aria-label="Profile statistics">
                <div className="profile-stat">
                  <strong>{profile.mazeCount ?? '—'}</strong>
                  <span>Mazes</span>
                </div>
                <div className="profile-stat">
                  <strong>{profile.followersCount.toLocaleString()}</strong>
                  <span>Followers</span>
                </div>
                <div className="profile-stat">
                  <strong>{profile.followingCount.toLocaleString()}</strong>
                  <span>Following</span>
                </div>
              </div>

              <div className={`profile-actions${isOwner ? ' profile-actions--owner' : ' profile-actions--visitor'}`}>
                {isOwner ? (
                  <>
                    <button
                      className="profile-button"
                      type="button"
                      onClick={() => { setOwnerPanel('edit'); setNotice(null); setFormError(null); setSaved(false); }}
                    >Edit Profile</button>
                    <button
                      className="profile-button profile-button--secondary"
                      type="button"
                      onClick={() => { setOwnerPanel('settings'); setNotice(null); }}
                    >Settings</button>
                  </>
                ) : (
                  <>
                    <button
                      className={`profile-button profile-button--follow${profile.isFollowing ? ' is-following' : ''}`}
                      type="button"
                      disabled={followPending}
                      aria-pressed={profile.isFollowing}
                      onClick={() => { void handleFollowToggle(); }}
                    >{followPending ? 'Please wait…' : profile.isFollowing ? 'Following' : 'Follow'}</button>
                    <button className="profile-button profile-button--secondary" type="button" disabled title="Messaging is not available yet">Message</button>
                  </>
                )}
              </div>
            </header>

            {profileError && profile ? <p className="profile-inline-error" role="alert">{profileError}</p> : null}
            {notice ? <p className="profile-inline-notice" role="status">{notice}</p> : null}

            <section className="profile-content" aria-label="Profile content">
              <div className="profile-primary-tabs" role="tablist" aria-label="Profile content type">
                <button id="profile-tab-games" type="button" role="tab" aria-controls="profile-panel-content" aria-selected={surface === 'games'} className={surface === 'games' ? 'is-active' : ''} onClick={() => setSurface('games')}>Games</button>
                <button id="profile-tab-treasuries" type="button" role="tab" aria-controls="profile-panel-content" aria-selected={surface === 'treasuries'} className={surface === 'treasuries' ? 'is-active' : ''} onClick={() => setSurface('treasuries')}>Treasuries</button>
              </div>

              {surface === 'games' ? (
                <div className="profile-filter-tabs" role="tablist" aria-label="Maze game status">
                  {(['finished', 'waiting', 'live'] as const).map((filter) => (
                    <button key={filter} type="button" role="tab" aria-selected={gameFilter === filter} className={gameFilter === filter ? 'is-active' : ''} onClick={() => setGameFilter(filter)}>{filter}</button>
                  ))}
                </div>
              ) : (
                <div className="profile-filter-tabs" role="tablist" aria-label="Treasury status">
                  {(['active', 'finished', 'all'] as const).map((filter) => (
                    <button key={filter} type="button" role="tab" aria-selected={treasuryFilter === filter} className={treasuryFilter === filter ? 'is-active' : ''} onClick={() => setTreasuryFilter(filter)}>{filter}</button>
                  ))}
                </div>
              )}

              <div id="profile-panel-content" className="profile-content-grid" role="tabpanel" aria-labelledby={surface === 'games' ? 'profile-tab-games' : 'profile-tab-treasuries'} aria-label={`${surface} ${activeFilterLabel}`}>
                <div className="profile-empty-state">
                  <span className="profile-empty-mark" aria-hidden="true">{surface === 'games' ? 'M' : 'T'}</span>
                  <h2>{emptyTitle}</h2>
                  <p>{emptyDescription}</p>
                </div>
              </div>
            </section>
          </>
        )
      ) : null}
    </section>
  );
}
