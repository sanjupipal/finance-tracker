import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  createAccount,
  createPerson,
  createRule,
  exportBackup,
  importBackup,
  loadSettings,
} from '../../services/api/settings';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';

export function SettingsPage() {
  const client = useQueryClient(); const { toast, show, clear } = useToast();
  const query = useQuery({ queryKey: ['settings'], queryFn: loadSettings });
  const [person, setPerson] = useState({ name: '', monthlyIncome: '' }); const [account, setAccount] = useState({ name: '', institution: '', accountType: 'BANK' }); const [rule, setRule] = useState({ pattern: '', merchantName: '', categoryId: '' });
  const action = useMutation({ mutationFn: async ({ type }: { type: 'person' | 'account' | 'rule' }) => type === 'person' ? createPerson(person.name, person.monthlyIncome) : type === 'account' ? createAccount(account.name, account.institution, account.accountType) : createRule(rule.pattern, rule.merchantName, rule.categoryId), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['settings'] }); show('Settings updated.'); }, onError: (e: Error) => show(e.message, 'error') });
  const exportJson = useMutation({ mutationFn: async () => { const data = await exportBackup(); const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'finance-tracker-backup.json'; anchor.click(); URL.revokeObjectURL(url); }, onSuccess: () => show('Backup exported.'), onError: (e: Error) => show(e.message, 'error') });
  const importJson = useMutation({ mutationFn: async (file: File) => { const text = await file.text(); return importBackup(JSON.parse(text)); }, onSuccess: async () => { await client.invalidateQueries({ queryKey: ['settings'] }); await client.invalidateQueries({ queryKey: ['transactions'] }); show('Backup imported.'); }, onError: (e: Error) => show(e.message, 'error') });
  if (query.isLoading) return <LoadingState />; if (query.isError || !query.data) return <ErrorState message="Unable to load settings." onRetry={() => query.refetch()} />;
  const data = query.data;
  return <div className="stack-lg narrow"><PageTitle title="Settings" />
    <Card><h2 className="card-title">Persons</h2><SettingsTable headers={['Name', 'Monthly Income']} rows={data.persons.map((p) => [p.name, `₹${p.monthlyIncome.toLocaleString('en-IN')}`])} empty="No persons found." /><div className="form-grid compact"><Input value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} placeholder="Name" required /><Input value={person.monthlyIncome} onChange={(e) => setPerson({ ...person, monthlyIncome: e.target.value })} type="number" step="0.01" placeholder="Income" /><Button onClick={() => person.name.trim() ? action.mutate({ type: 'person' }) : show('Name is required.', 'error')} disabled={action.isPending}>Add</Button></div></Card>
    <Card><h2 className="card-title">Accounts</h2><SettingsTable headers={['Name', 'Institution', 'Type']} rows={data.accounts.map((a) => [a.name, a.institution, a.accountType])} empty="No accounts found." /><div className="form-grid compact"><Input value={account.name} onChange={(e) => setAccount({ ...account, name: e.target.value })} placeholder="Name" /><Input value={account.institution} onChange={(e) => setAccount({ ...account, institution: e.target.value })} placeholder="Institution" /><Select value={account.accountType} onChange={(e) => setAccount({ ...account, accountType: e.target.value })}><option>BANK</option><option>CREDIT_CARD</option><option>CASH</option><option>WALLET</option></Select><Button onClick={() => account.name && account.institution ? action.mutate({ type: 'account' }) : show('Name and institution are required.', 'error')} disabled={action.isPending}>Add</Button></div></Card>
    <Card><h2 className="card-title">Merchant Rules</h2><SettingsTable headers={['Pattern', 'Merchant', 'Category']} rows={data.rules.map((r) => [r.pattern, r.merchantName, r.categoryId])} empty="No merchant rules found." /><div className="form-grid compact"><Input value={rule.pattern} onChange={(e) => setRule({ ...rule, pattern: e.target.value })} placeholder="Pattern" /><Input value={rule.merchantName} onChange={(e) => setRule({ ...rule, merchantName: e.target.value })} placeholder="Merchant" /><Select value={rule.categoryId} onChange={(e) => setRule({ ...rule, categoryId: e.target.value })}><option value="">Category</option>{data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select><Button onClick={() => rule.pattern && rule.merchantName && rule.categoryId ? action.mutate({ type: 'rule' }) : show('Pattern, merchant and category are required.', 'error')} disabled={action.isPending}>Add</Button></div></Card>
    <Card><h2 className="card-title">Backup</h2><div className="backup-actions"><Button variant="success" onClick={() => exportJson.mutate()} disabled={exportJson.isPending}>Export JSON</Button><label className="file-button">Choose JSON file<input type="file" accept=".json" onChange={(e) => { const file = e.target.files?.[0]; if (file) importJson.mutate(file); }} hidden /></label></div></Card>
    {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
  </div>;
}

function SettingsTable({ headers, rows, empty }: { headers: string[]; rows: string[][]; empty: string }) { return rows.length ? <div className="table-wrap"><table><thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j}>{value}</td>)}</tr>)}</tbody></table></div> : <EmptyState message={empty} />; }
