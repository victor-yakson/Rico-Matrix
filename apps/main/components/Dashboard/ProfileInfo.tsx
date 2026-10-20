'use client';

import { useAccount } from 'wagmi';
import { formatUnits } from 'viem';
import { useTranslations } from 'next-intl';
import { ProgressBar } from '@rico-matrix/ui';
import { RICO_CLAIM_DISABLED, ROYALTY_CLAIMS_DISABLED } from '../../hooks/useQuantuMatrix';

interface ProfileInfoProps {
  userData: any;
  rewardTokenAddress?: string;
  onClaimRico?: () => Promise<void> | void;
  isClaimingRico?: boolean;
  onClaimRoyalty?: () => Promise<void> | void;
  isClaimingRoyalty?: boolean;
}

const ProfileInfo = ({
  userData,
  rewardTokenAddress,
  onClaimRico,
  isClaimingRico = false,
  onClaimRoyalty,
  isClaimingRoyalty = false,
}: ProfileInfoProps) => {
  // Same minimum the hook enforces before sending claimRoyalty.
  const canClaimRoyalty =
    !ROYALTY_CLAIMS_DISABLED && Number(userData?.royaltyAvailable || 0) >= 0.5;
  const { address } = useAccount();
  const t = useTranslations('Dashboard.profile');
  const tDashboard = useTranslations('Dashboard.page');

  const formatAddress = (addr: string) => {
    if (!addr) return '';
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  const formatCurrency = (amount: string | number) => {
    const num = typeof amount === 'string' ? parseFloat(amount) : amount;
    if (isNaN(num)) return '0.00';
    return num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatRICO = (amount: string) => {
    const num = parseFloat(amount || '0');
    if (num >= 1000000) {
      return (num / 1000000).toFixed(2) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(2) + 'K';
    }
    return num.toFixed(2);
  };

  // Calculate total RICO stats
  const ricoTotal = userData?.ricoShouldHave || '0';
  const ricoReceived = userData?.ricoSent || '0';
  const ricoPending = userData?.ricoPending || '0';
  const hasRICOData = parseFloat(ricoTotal) > 0 || parseFloat(ricoPending) > 0;
  const canClaimRico = parseFloat(ricoPending) > 0 && !RICO_CLAIM_DISABLED;

  // Calculate distribution percentage
  const ricoDistributionPercentage = parseFloat(ricoTotal) > 0 
    ? (parseFloat(ricoReceived) / parseFloat(ricoTotal)) * 100 
    : 0;

  return (
    <div className="p-1">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-xl font-bold text-slate-50">{t('title')}</h3>
        <div className={`theme-chip ${userData?.exists ? 'theme-chip--gold' : ''}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${userData?.exists ? 'bg-emerald-400' : 'bg-slate-500'}`} />
          {userData?.exists ? t('status.active') : t('status.inactive')}
        </div>
      </div>

      {/* Wallet Address */}
      <div className="mb-6">
        <p className="text-sm text-slate-400 mb-1">{t('wallet.title')}</p>
        <div className="flex items-center justify-between theme-card-compact p-3">
          <span className="text-slate-200 font-medium">{formatAddress(address || '')}</span>
          <button
            onClick={() => address && navigator.clipboard.writeText(address)}
            className="text-slate-400 hover:text-slate-300 p-1 hover:bg-slate-800/50 rounded transition-all"
            title={t('wallet.copy')}
          >
            📋
          </button>
        </div>
      </div>

      {/* Reader ID and Referrer (if exists) */}
      {userData?.exists && (
        <>
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="theme-card-compact p-4">
              <p className="text-xs text-slate-400 mb-1">{t('readerId')}</p>
              <p className="text-lg font-bold text-slate-100">
                #{userData.readerId || '--'}
              </p>
            </div>
            <div className="theme-card-compact p-4">
              <p className="text-xs text-slate-400 mb-1">{t('referrer')}</p>
              <p className="text-sm font-medium text-slate-200">
                {userData.referrer ? formatAddress(userData.referrer) : t('none')}
              </p>
            </div>
          </div>

          {/* Partners Count */}
          <div className="mb-6">
            <div className="theme-stat-panel p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-yellow-300 mb-1">{t('partners.title')}</p>
                  <p className="text-2xl font-bold text-slate-50">
                    {userData.partnersCount || 0}
                  </p>
                </div>
                <div className="text-3xl text-yellow-400/50">👥</div>
              </div>
              <p className="text-xs text-slate-500 mt-2">
                {t('partners.description')}
              </p>
            </div>
          </div>

          {/* RICO Farming Section - Only show if user has RICO data */}
          {hasRICOData && (
            <div className="mb-6">
              <div className="theme-stat-panel p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-semibold text-yellow-400 flex items-center gap-2">
                    <span className="text-lg">🪙</span> {t('rico.title')}
                  </h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={process.env.NEXT_PUBLIC_STAKING_APP_URL || "https://stake.ricomatrix.com"}
                      className="text-xs text-yellow-100 hover:text-white flex items-center gap-1 px-3 py-1.5 rounded-lg bg-yellow-700/20 border border-yellow-600/40 hover:bg-yellow-600/20 transition-all"
                    >
                      <span>{tDashboard("ricoFarmingSection.viewRico")}</span>
                      <span>→</span>
                    </a>
                    {rewardTokenAddress && (
                      <a
                        href={`https://bscscan.com/token/${rewardTokenAddress}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-yellow-400 hover:text-yellow-300 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-yellow-900/20 border border-yellow-700/40 hover:bg-yellow-800/20 transition-all"
                      >
                        <span>{tDashboard("ricoFarmingSection.viewToken")}</span>
                        <span>↗</span>
                      </a>
                    )}
                  </div>
                </div>
                
                {/* RICO Stats Grid */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-400">{t('rico.stats.totalEarned')}</span>
                    <span className="text-lg font-bold text-yellow-300">{formatRICO(ricoTotal)} RICO</span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-400">{t('rico.stats.received')}</span>
                    <span className="text-lg font-bold text-amber-300">{formatRICO(ricoReceived)} RICO</span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-400">{t('rico.stats.pending')}</span>
                    <span className="text-lg font-bold text-yellow-300">{formatRICO(ricoPending)} RICO</span>
                  </div>
                </div>
                
                {/* Distribution Progress Bar */}
                <ProgressBar
                  className="mt-4"
                  label={t('rico.progress')}
                  valueLabel={`${ricoDistributionPercentage.toFixed(1)}%`}
                  percent={ricoDistributionPercentage}
                />
                
                {/* Farming Info */}
                <div className="mt-3 text-xs text-slate-500">
                  <p>{t('rico.info.ratio')}</p>
                  <p className="mt-1">{t('rico.info.pending')}</p>
                </div>

                {onClaimRico && (
                  <button
                    onClick={onClaimRico}
                    disabled={!canClaimRico || isClaimingRico}
                    className={`mt-4 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-all ${
                      canClaimRico && !isClaimingRico
                        ? 'bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-200 text-black shadow-[0_10px_26px_rgba(241,210,133,0.35)] hover:brightness-110'
                        : 'bg-slate-900/60 text-slate-500 border border-slate-700/50 cursor-not-allowed'
                    }`}
                  >
                    {RICO_CLAIM_DISABLED ? 'Claim disabled' : isClaimingRico ? t('rico.claiming') : t('rico.claim')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Royalty Section */}
          <div className="mb-6">
            <div className="theme-stat-panel p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-yellow-300 flex items-center gap-2">
                  <span className="text-lg">👑</span> {t('royalty.title')}
                </h4>
                <span className="text-xs px-2 py-1 rounded-full bg-yellow-900/20 text-amber-300">
                  {userData.royaltyPercent || 0}%
                </span>
              </div>
              
              <div className="space-y-2 mb-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-400">{t('royalty.available')}</span>
                  <span className="text-lg font-bold text-amber-300">
                    ${formatCurrency(userData.royaltyAvailable || 0)}
                  </span>
                </div>
                
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-400">{t('royalty.claimed')}</span>
                  <span className="text-lg font-bold text-slate-300">
                    ${formatCurrency(userData.royaltiesClaimed || 0)}
                  </span>
                </div>
              </div>
              
              <div className="text-xs text-slate-500">
                {t('royalty.description')}
              </div>

              {onClaimRoyalty && (
                <button
                  onClick={onClaimRoyalty}
                  disabled={!canClaimRoyalty || isClaimingRoyalty}
                  className={`mt-4 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-all ${
                    canClaimRoyalty && !isClaimingRoyalty
                      ? 'bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-200 text-black shadow-[0_10px_26px_rgba(241,210,133,0.35)] hover:brightness-110'
                      : 'bg-slate-900/60 text-slate-500 border border-slate-700/50 cursor-not-allowed'
                  }`}
                >
                  {ROYALTY_CLAIMS_DISABLED
                    ? 'Claim disabled'
                    : isClaimingRoyalty
                      ? 'Claiming…'
                      : canClaimRoyalty
                        ? `Claim $${formatCurrency(userData.royaltyAvailable || 0)} royalty`
                        : 'Claim royalty (min $0.50)'}
                </button>
              )}
            </div>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="theme-card-compact p-3">
              <p className="text-xs text-slate-400 mb-1">{t('tracks.track1')}</p>
              <p className="text-lg font-bold text-yellow-300">
                {userData.track1Unlocked || 0}/12
              </p>
            </div>
            <div className="theme-card-compact p-3">
              <p className="text-xs text-slate-400 mb-1">{t('tracks.track2')}</p>
              <p className="text-lg font-bold text-yellow-300">
                {userData.track2Unlocked || 0}/12
              </p>
            </div>
          </div>

          {/* Total Earnings */}
          <div className="theme-stat-panel p-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-yellow-400">{t('earnings.title')}</h4>
              <div className="text-xl">💰</div>
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-400">{t('earnings.track1')}</span>
                <span className="text-lg font-bold text-yellow-300">
                  ${formatCurrency(userData.track1TotalEarned || 0)}
                </span>
              </div>
              
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-400">{t('earnings.track2')}</span>
                <span className="text-lg font-bold text-yellow-300">
                  ${formatCurrency(userData.track2TotalEarned || 0)}
                </span>
              </div>
              
              <div className="pt-2 border-t border-slate-700/50">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-semibold text-slate-300">{t('earnings.total')}</span>
                  <span className="text-xl font-bold text-slate-50">
                    ${formatCurrency(
                      (parseFloat(userData.track1TotalEarned || 0) + 
                       parseFloat(userData.track2TotalEarned || 0))
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Not Registered Message */}
      {!userData?.exists && (
        <div className="text-center py-8">
          <div className="text-4xl mb-4">📚</div>
          <h4 className="text-lg font-semibold text-slate-300 mb-2">
            {t('notRegistered.title')}
          </h4>
          <p className="text-sm text-slate-500 mb-4">
            {t('notRegistered.message')}
          </p>
          <div className="text-xs text-slate-600 space-y-1">
            {t.raw('notRegistered.features').map((feature: string, index: number) => (
              <p key={index}>• {feature}</p>
            ))}
          </div>
        </div>
      )}

      {/* Last Updated */}
      <div className="mt-6 pt-4 border-t border-slate-800/50">
        <p className="text-xs text-slate-600 text-center">
          {t('lastUpdated')}
        </p>
      </div>
    </div>
  );
};

export default ProfileInfo;
