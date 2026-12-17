import { AuthProvider } from '../context/AuthContext';
import { AssistantProvider } from '../context/AssistantContext';
import { UserPreferencesProvider } from '../context/UserPreferencesContext';
import { AppRouter } from './router';

export function App() {
  return (
    <AuthProvider>
      <UserPreferencesProvider>
        <AssistantProvider>
          <AppRouter />
        </AssistantProvider>
      </UserPreferencesProvider>
    </AuthProvider>
  );
}
