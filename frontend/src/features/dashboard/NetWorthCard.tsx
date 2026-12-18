import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { InlineAlert } from '../../components/ui/Feedback';
import { useAuthorization } from '../../security/useAuthorization';
import type { DashboardOverview } from '../../types/domain';
import { GatedLink } from './GatedLink';
import { WidgetBody, WidgetCard, type WidgetQuery } from './WidgetCard';

export function NetWorthCard({
  overview,
  scope,
  onSetBalances,
}: {
  overview: WidgetQuery<DashboardOverview>;
  scope: string;
  onSetBalances: () => void;
}) {
  const { can } = useAuthorization();
  return (
    <WidgetCard area="kpis" className="dash-networth" title="Net worth" scope={scope}>
      <WidgetBody query={overview} what="net worth">
        {({ netWorth }) =>
          netWorth ? (
            <>
              <div className="metric-value">
                <Amount value={netWorth.netWorth} />
              </div>
              <dl className="nw-rows">
                <div>
                  <dt>Bank &amp; wallets</dt>
                  <dd>
                    <Amount value={netWorth.liquidAssets} />
                  </dd>
                </div>
                <div>
                  <dt>Invested (at cost)</dt>
                  <dd>
                    <Amount value={netWorth.investedPrincipal} />
                  </dd>
                </div>
                <div>
                  <dt>Card &amp; loan liabilities</dt>
                  <dd>
                    <Amount value={netWorth.totalLiabilities} />
                  </dd>
                </div>
              </dl>
              <p className="metric-context">Invested shows amounts contributed, not market value.</p>
              {netWorth.untrackedAccountNames.length ? (
                <InlineAlert
                  variant="warning"
                  action={
                    can('accounts.manage') ? (
                      <Button variant="secondary" onClick={onSetBalances}>
                        Set balances
                      </Button>
                    ) : undefined
                  }
                >
                  Excludes {netWorth.untrackedAccountNames.join(', ')}: no balance
                </InlineAlert>
              ) : null}
              <GatedLink to="/wealth?tab=accounts" className="dash-link">
                Accounts &amp; net worth
              </GatedLink>
            </>
          ) : (
            <p className="muted">Net worth is not available.</p>
          )
        }
      </WidgetBody>
    </WidgetCard>
  );
}
