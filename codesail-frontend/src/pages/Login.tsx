import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Code2, ShieldCheck } from 'lucide-react';
import { Button, Card } from '../components/ui';
import { Role } from '../types';
import { api } from '../services/apiClient';

interface LoginResponse {
  success: boolean;
  data: {
    token: string;
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
    };
  };
  message: string;
}

export function Login({
  onLogin,
}: {
  onLogin: (user: LoginResponse['data']['user']) => void;
}) {
  const nav = useNavigate();

  const [email, setEmail] = useState('student@codesail.com');
  const [password, setPassword] = useState('Student@123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);
    setError('');

    try {
      const response = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      const { token, user } = response.data;

      localStorage.setItem('codesail-token', token);
      localStorage.setItem('codesail-user', JSON.stringify(user));

      onLogin(user);

      nav(`/${user.role.toLowerCase()}/dashboard`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Login failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-[#f5f7fa] p-5">
      <div className="w-full max-w-md">

        <div className="mb-7 flex items-center justify-center gap-2">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600 text-white">
            <Code2 />
          </span>

          <span className="text-2xl font-bold">CodeSail</span>
        </div>

        <Card className="p-8">

          <div className="mb-7">
            <h1 className="text-2xl font-bold">
              Welcome back
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Sign in to your institutional coding workspace.
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">

            <label className="block text-sm font-medium">
              Institutional email

              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5"
              />
            </label>

            <label className="block text-sm font-medium">
              Password

              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5"
              />
            </label>

            {error && (
              <div className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <Button
              className="w-full"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </Button>

          </form>

          <div className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700">
            <ShieldCheck size={15} />
            Authenticated through CodeSail backend.
          </div>

        </Card>
      </div>
    </div>
  );
}