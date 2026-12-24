import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLocationKey } from '../../app/navigation';
import { UserAvatar } from '../../components/account/UserAvatar';
import { AvatarCropper } from './AvatarCropper';
import type { ProfileSocialLinks } from '../../platform/identity/identity-types';
import { useIdentity } from '../../platform/identity/IdentityProvider';
import { getPublicProfile, setProfileFollow, type PublicProfile } from '../../platform/identity/identity-client';
import './profile-page.css';

type ProfileSurface = 'miner' | 'treasuries';
type TreasuryFilter = 'active' | 'finished' | 'all';
type OwnerPanel = 'content' | 'edit' | 'settings';

const EMPTY_SOCIAL_LINKS: ProfileSocialLinks = { telegram: null, x: null, instagram: null, discord: null, linkedin: null };
const MAX_AVATAR_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp']);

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
  const { status, isAuthenticated, user, error: identityError, refreshSession, updateProfile, updateAvatar, resetAvatar } = useIdentity();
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
  const [surface, setSurface] = useState<ProfileSurface>('miner');
  const [minerBestDepth] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('hollld-miner-best:v1') || '{}') as { depth?: number };
      return Math.max(0, Number(saved.depth) || 0);
    } catch {
      return 0;
    }
  });
  const [treasuryFilter, setTreasuryFilter] = useState<TreasuryFilter>('active');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [socialLinks, setSocialLinks] = useState<ProfileSocialLinks>(EMPTY_SOCIAL_LINKS);
  const [avatarCropFile, setAvatarCropFile] = useState<File | null>(null);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [replaceAvatarConfirm, setReplaceAvatarConfirm] = useState(false);
  const [resetAvatarConfirm, setResetAvatarConfirm] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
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
    setBio(user?.bio ?? '');
    setWebsiteUrl(user?.websiteUrl ?? '');
    setSocialLinks(user?.socialLinks ?? EMPTY_SOCIAL_LINKS);
  }, [user?.id, user?.username, user?.bio, user?.websiteUrl, user?.socialLinks]);

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || !isAuthenticated || saving) return;

    setSaving(true);
    setSaved(false);
    setFormError(null);
    try {
      await updateProfile({
        username: username.trim() || null,
        bio: bio.trim() || null,
        websiteUrl: websiteUrl.trim() || null,
        socialLinks: {
          telegram: socialLinks.telegram?.trim() || null,
          x: socialLinks.x?.trim() || null,
          instagram: socialLinks.instagram?.trim() || null,
          discord: socialLinks.discord?.trim() || null,
          linkedin: socialLinks.linkedin?.trim() || null,
        },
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

  function handleAvatarFileSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setAvatarError(null);
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      setAvatarError('Choose a JPG, PNG, WebP, GIF, AVIF or BMP image. SVG files are not accepted.');
      return;
    }
    if (file.size > MAX_AVATAR_FILE_SIZE) {
      setAvatarError('The selected image is larger than 5 MB.');
      return;
    }
    if (user?.avatarUrl) {
      setPendingAvatarFile(file);
      setReplaceAvatarConfirm(true);
      return;
    }
    setAvatarCropFile(file);
  }

  function confirmAvatarReplacement() {
    if (!pendingAvatarFile) return;
    setAvatarCropFile(pendingAvatarFile);
    setPendingAvatarFile(null);
    setReplaceAvatarConfirm(false);
  }

  async function handleAvatarCropSave(image: Blob) {
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const updatedUser = await updateAvatar(image);
      setProfile((current) => current ? { ...current, avatarUrl: updatedUser.avatarUrl ?? null } : current);
      setAvatarCropFile(null);
      setNotice('Profile photo updated.');
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'The profile photo could not be uploaded.');
      throw error;
    } finally {
      setAvatarBusy(false);
    }
  }

  async function confirmResetAvatar() {
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const updatedUser = await resetAvatar();
      setProfile((current) => current ? { ...current, avatarUrl: updatedUser.avatarUrl ?? null } : current);
      setNotice('Default profile avatar restored.');
      setResetAvatarConfirm(false);
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'The profile photo could not be reset.');
    } finally {
      setAvatarBusy(false);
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

  const displayName = profile?.username || (isOwner && user ? shortenAddress(user.walletAddress) : 'Hollld Explorer');
  const activeFilterLabel = surface === 'miner' ? 'best run' : treasuryFilter;
  const emptyTitle = surface === 'miner'
    ? isOwner ? 'Your next record starts underground' : 'No Miner records shared yet'
    : treasuryFilter === 'all' ? 'No Treasury activity yet' : `No ${treasuryFilter} Treasuries yet`;
  const emptyDescription = surface === 'miner'
    ? isOwner ? 'Your deepest descent is saved in this browser. Start an expedition to build your Miner record.' : 'This explorer has not shared any Miner expedition records yet.'
    : isOwner ? 'Your Treasury posts and positions will appear here.' : 'This profile has no Treasury posts in this category.';

  return (
    <section className="route-view profile-page" data-profile-screen={isOwner && ownerPanel !== 'content' ? ownerPanel : undefined} aria-label={isOwner && ownerPanel !== 'content' ? (ownerPanel === 'edit' ? 'Edit profile' : 'Profile settings') : `${displayName} profile`}>
      {status === 'checking' || profileLoading ? (
        <section className="profile-state" role="status">
          <span className="profile-state-mark" aria-hidden="true">H</span>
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

                  <button
                    className="profile-close-button"
                    type="button"
                    aria-label="Back to profile"
                    onClick={() => setOwnerPanel('content')}
                  >
                    <span aria-hidden="true" />
                  </button>

                </div>
                {profileError ? <p className="profile-inline-error" role="alert">{profileError}</p> : null}
                <section className="profile-avatar-settings" aria-label="Profile photo">
                  <UserAvatar size="large" shape="square" className="profile-avatar-preview" label="Current profile photo" src={user?.avatarUrl} />
                  <div className="profile-avatar-settings-copy">
                    <span>Upload an image or take a photo</span>
                    <small>JPG, PNG, WebP, GIF, AVIF or BMP</small>
                    <small>Max 5MB</small>
                    <div className="profile-avatar-actions">
                      <button className="profile-button profile-button--secondary" type="button" onClick={() => galleryInputRef.current?.click()} disabled={avatarBusy}>Upload</button>
                      <button className="profile-button profile-button--secondary" type="button" onClick={() => cameraInputRef.current?.click()} disabled={avatarBusy}>Camera</button>
                      {user?.avatarUrl ? <button className="profile-text-button profile-avatar-reset" type="button" onClick={() => setResetAvatarConfirm(true)} disabled={avatarBusy}>Use default</button> : null}
                    </div>
                  </div>
                  <input ref={galleryInputRef} className="profile-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp" onChange={handleAvatarFileSelection} />
                  <input ref={cameraInputRef} className="profile-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp" capture="user" onChange={handleAvatarFileSelection} />
                </section>
                {avatarError ? <p className="profile-form-message is-error" role="alert">{avatarError}</p> : null}
                <form className="profile-edit-form" onSubmit={handleProfileSave}>
                  <label className="profile-field"><span>Username</span><input type="text" name="username" value={username} onChange={(event) => { setUsername(event.target.value); setSaved(false); }} minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" autoComplete="nickname" placeholder="hollld_explorer" /><small>3–20 characters · Letters, numbers and underscores.</small></label>
                  <label className="profile-field profile-field--bio"><span>Bio</span><textarea name="bio" value={bio} onChange={(event) => { setBio(event.target.value); setSaved(false); }} maxLength={160} rows={5} placeholder="Tell the Hollld community about yourself" /><small>{bio.length}/160</small></label>
                  <label className="profile-field"><span>Website</span><input type="url" name="websiteUrl" value={websiteUrl} onChange={(event) => { setWebsiteUrl(event.target.value); setSaved(false); }} maxLength={2048} placeholder="https://example.fun" /></label>
                  <label className="profile-field"><span>Telegram</span><input type="url" name="telegram" value={socialLinks.telegram ?? ''} onChange={(event) => { setSocialLinks((current) => ({ ...current, telegram: event.target.value || null })); setSaved(false); }} maxLength={2048} placeholder="https://t.me/username" /></label>
                  <label className="profile-field"><span>X</span><input type="url" name="x" value={socialLinks.x ?? ''} onChange={(event) => { setSocialLinks((current) => ({ ...current, x: event.target.value || null })); setSaved(false); }} maxLength={2048} placeholder="https://x.com/username" /></label>
                  <label className="profile-field"><span>Instagram</span><input type="url" name="instagram" value={socialLinks.instagram ?? ''} onChange={(event) => { setSocialLinks((current) => ({ ...current, instagram: event.target.value || null })); setSaved(false); }} maxLength={2048} placeholder="https://instagram.com/username" /></label>
                  <label className="profile-field"><span>Discord</span><input type="url" name="discord" value={socialLinks.discord ?? ''} onChange={(event) => { setSocialLinks((current) => ({ ...current, discord: event.target.value || null })); setSaved(false); }} maxLength={2048} placeholder="https://discord.gg/invite" /></label>
                  <label className="profile-field"><span>LinkedIn</span><input type="url" name="linkedin" value={socialLinks.linkedin ?? ''} onChange={(event) => { setSocialLinks((current) => ({ ...current, linkedin: event.target.value || null })); setSaved(false); }} maxLength={2048} placeholder="https://linkedin.com/in/username" /></label>
                  {formError ? <p className="profile-form-message is-error" role="alert">{formError}</p> : null}
                  {saved ? <p className="profile-form-message is-success" role="status">Profile saved.</p> : null}
                  <div className="profile-form-actions"><button className="profile-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button><span>Wallet ownership verified</span></div>
                </form>
                {replaceAvatarConfirm ? (
                  <div className="profile-confirm-backdrop" role="presentation">
                    <section className="profile-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="profile-replace-avatar-title">
                      <h2 id="profile-replace-avatar-title">Replace profile photo?</h2>
                      <p>Your current uploaded photo will be replaced after you crop and save the new one. If the upload fails, your current photo stays in place.</p>
                      <div className="profile-form-actions">
                        <button className="profile-button profile-button--secondary" type="button" onClick={() => { setReplaceAvatarConfirm(false); setPendingAvatarFile(null); }}>Cancel</button>
                        <button className="profile-button" type="button" onClick={confirmAvatarReplacement}>Continue</button>
                      </div>
                    </section>
                  </div>
                ) : null}
                {resetAvatarConfirm ? (
                  <div className="profile-confirm-backdrop" role="presentation">
                    <section className="profile-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="profile-reset-avatar-title">
                      <h2 id="profile-reset-avatar-title">Remove uploaded photo?</h2>
                      <p>The uploaded image will be deleted and your default profile avatar will be restored.</p>
                      <div className="profile-form-actions">
                        <button className="profile-button profile-button--secondary" type="button" onClick={() => setResetAvatarConfirm(false)} disabled={avatarBusy}>Cancel</button>
                        <button className="profile-button" type="button" onClick={() => { void confirmResetAvatar(); }} disabled={avatarBusy}>{avatarBusy ? 'Removing…' : 'Remove photo'}</button>
                      </div>
                    </section>
                  </div>
                ) : null}
                {avatarCropFile ? <AvatarCropper file={avatarCropFile} onCancel={() => setAvatarCropFile(null)} onConfirm={handleAvatarCropSave} busy={avatarBusy} /> : null}
              </>
            ) : (
              <>
                <div className="profile-panel-heading">
                  <h1 id="profile-settings-heading">Settings</h1>

                  <button
                    className="profile-close-button"
                    type="button"
                    aria-label="Back to profile"
                    onClick={() => setOwnerPanel('content')}
                  >
                    <span aria-hidden="true" />
                  </button>

                </div>
                {notice ? <p className="profile-inline-notice" role="status">{notice}</p> : null}
                <div className="profile-settings-list">
                  <div className="profile-setting-row"><div><strong>Profile link</strong><span>Share your public Hollld profile.</span></div><button className="profile-button profile-button--small" type="button" onClick={() => { void copyProfileLink(); }}>Copy link</button></div>
                  <div className="profile-setting-row"><div><strong>Connected wallet</strong><span>{shortenAddress(user?.walletAddress ?? '')}</span></div><span className="profile-setting-status">Verified</span></div>
                  <div className="profile-setting-row"><div><strong>Profile visibility</strong><span>Your profile is available to signed-in Hollld members.</span></div><span className="profile-setting-status">Members</span></div>
                </div>
              </>
            )}
          </section>
        ) : (
          <>
            <header className="profile-heading-card">
              <div className="profile-identity-block">
                <div className="profile-avatar-frame">
                  <UserAvatar size="large" shape="square" className="profile-avatar-fill" label={`${displayName} avatar`} src={profile.avatarUrl} />
                </div>
                <div className="profile-identity-copy">
                  <h3>{displayName}</h3>
                  {profile.bio ? <p className="profile-bio">{profile.bio}</p> : null}
                  {profile.websiteUrl ? (
                    <a className="profile-website" href={profile.websiteUrl} target="_blank" rel="noopener noreferrer">{profile.websiteUrl.replace(/^https:\/\//, '')}</a>
                  ) : null}
                  {profile.socialLinks ? (
                    <nav className="profile-social-links" aria-label="Social links">
                      {([['telegram', 'Telegram'], ['x', 'X'], ['instagram', 'Instagram'], ['discord', 'Discord'], ['linkedin', 'LinkedIn']] as const).map(([key, label]) => {
                        const href = profile.socialLinks?.[key];
                        return href ? <a key={key} href={href} target="_blank" rel="noopener noreferrer">{label}</a> : null;
                      })}
                    </nav>
                  ) : null}
                </div>
              </div>

              <div className="profile-stat-list" aria-label="Profile statistics">
                <div className="profile-stat">
                  <strong>{isOwner ? minerBestDepth.toLocaleString() : '—'}</strong>
                  <span>Best depth (m)</span>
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
                <button id="profile-tab-miner" type="button" role="tab" aria-controls="profile-panel-content" aria-selected={surface === 'miner'} className={surface === 'miner' ? 'is-active' : ''} onClick={() => setSurface('miner')}>Miner</button>
                <button id="profile-tab-treasuries" type="button" role="tab" aria-controls="profile-panel-content" aria-selected={surface === 'treasuries'} className={surface === 'treasuries' ? 'is-active' : ''} onClick={() => setSurface('treasuries')}>Treasuries</button>
              </div>

              {surface === 'miner' ? (
                <div className="profile-filter-tabs profile-filter-tabs--static" aria-label="Miner records">
                  <span>PERSONAL BEST · THIS DEVICE</span>
                </div>
              ) : (
                <div className="profile-filter-tabs" role="tablist" aria-label="Treasury status">
                  {(['active', 'finished', 'all'] as const).map((filter) => (
                    <button key={filter} type="button" role="tab" aria-selected={treasuryFilter === filter} className={treasuryFilter === filter ? 'is-active' : ''} onClick={() => setTreasuryFilter(filter)}>{filter}</button>
                  ))}
                </div>
              )}

              <div id="profile-panel-content" className="profile-content-grid" role="tabpanel" aria-labelledby={surface === 'miner' ? 'profile-tab-miner' : 'profile-tab-treasuries'} aria-label={`${surface} ${activeFilterLabel}`}>
                <div className="profile-empty-state">
                  <span className="profile-empty-mark" aria-hidden="true">{surface === 'miner' ? '⛏' : 'T'}</span>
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
