import { AssistantProvider } from '../context/AssistantContext';
import { UserPreferencesProvider } from '../context/UserPreferencesContext';
import { AppRouter } from './router';

export function App() {
  return (
    <UserPreferencesProvider>
      <AssistantProvider>
        <AppRouter />
      </AssistantProvider>
    </UserPreferencesProvider>
  );
}
