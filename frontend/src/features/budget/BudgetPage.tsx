import { Card, PageTitle } from '../../components/common/ui';

export function BudgetPage() {
  return <div className="stack-lg narrow"><PageTitle title="Budget" /><Card><div className="empty-state"><strong>No Budget Thymeleaf template or backend contract was present in the supplied project archive.</strong><p>The React route is intentionally not fabricating budget fields or endpoints. Add the corresponding Spring Boot page/API contract and this area can be wired into the same architecture.</p></div></Card></div>;
}
