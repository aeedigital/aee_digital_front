'use client';

import { useUser } from "@/context/UserContext";
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Cookies from 'js-cookie';

import { getInitialPage } from '@/app/actions/permitions';

import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {UserRole} from '@/app/actions/permitions'
import { apiUrl } from "@/lib/api";
import { getPrimaryRole, normalizeRoles } from "@/lib/access-control";

type Authorization = {
  role: UserRole;
  groups: UserRole[];
  scope?: string;
}

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  const { setUser } = useUser();

  async function Auth(user: string, pass: string): Promise<Authorization>{
    
    const query = new URLSearchParams({ user, pass }).toString();
    const users: any[] = await fetch(apiUrl(`/passes?${query}`)).then((res) => res.json());
    if (!Array.isArray(users) || users.length === 0) {
      throw new Error("Credenciais inválidas");
    }
   
    const userInfo = users[0];
    // const {groups: [role], scope_id: scope} = userInfo

    const groups = normalizeRoles(userInfo?.groups);
    const role = getPrimaryRole(groups);
    let scope

    if (!role) {
      throw new Error("Usuário sem grupo de acesso reconhecido");
    }
    
    if(userInfo?.scope_id != "*")
    {
        scope = userInfo?.scope_id
    }

    setUser({
      _id: userInfo._id,
      user,
      pass,
      role,
      groups,
      scope
    });

    // Atualiza lastLogged (não bloqueia login se falhar)
    try {
      await fetch(apiUrl(`/passes/${userInfo._id}/last-logged-in`), {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          lastLogged: new Date().toISOString(),
        }),
      });
    } catch (err) {
      console.warn("Não foi possível atualizar lastLogged", err);
    }

    return {
        scope,
        groups,
        role
    }
  }

  const handleLogin = async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const auth = await Auth(username, password);
      if (auth) {
        const { role, scope } = auth;
        Cookies.set('userType', role);

        if (scope) {
          Cookies.set('scope', scope);
        }

        const redirect = searchParams.get("redirect");
        if (redirect) {
          router.push(redirect);
        } else {
          const initialPage = getInitialPage(role, scope);
          if (!initialPage) {
            throw new Error("Página não encontrada");
          }
          router.push(initialPage);
        }
      } else {
        setErrorMessage('Usuário ou senha inválidos. Verifique e tente novamente.');
      }
    } catch (error) {
      setErrorMessage('Não foi possível entrar. Confira usuário e senha e tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto flex flex-wrap lg:flex-nowrap p-4">
        {/* Left Section */}
        <div className="w-full lg:w-1/2 flex flex-col justify-center items-start p-6 bg-white rounded-lg shadow-lg lg:mr-4">
          <h2 className="text-3xl font-bold text-gray-800 mb-4">CADASTRO ANUAL AEE</h2>
          <h5 className="text-gray-700 leading-relaxed text-base">
            Seja bem-vindo à página de cadastro das casas espíritas filiadas à Aliança Espírita Evangélica!<br /><br />
            Com o usuário e senha de sua Casa Espírita recebida do seu coordenador regional, você poderá acessar a página do cadastro e atualizar os dados!<br /><br />
            Ficou com dúvidas? Entre em contato com o coordenador de sua regional, ou fale com a Secretaria da Aliança (<a href="mailto:alianca@alianca.org.br" className="text-blue-500 hover:underline">alianca@alianca.org.br</a> WhatsApp <b>11 3105-5894</b>).
          </h5>
        </div>

        {/* Right Section */}
        <div className="w-full lg:w-1/2 flex justify-center items-center">
          <Card className="w-full max-w-md shadow-lg">
            <CardHeader>
              <CardTitle className="text-center text-2xl font-semibold">Login</CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
              <Input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                disabled={isLoading}
                className="w-full"
              />
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                disabled={isLoading}
                className="w-full"
              />
            </CardContent>

            <CardFooter className="flex flex-col items-center space-y-2">
              <Button onClick={handleLogin} disabled={isLoading} className="w-full">
                {isLoading ? 'Carregando...' : 'Login'}
              </Button>
              {errorMessage && (
                <p className="text-red-600 text-sm text-center w-full">{errorMessage}</p>
              )}
              {/* <p className="text-sm text-gray-500">
                Não tem uma conta?{' '}
                <a href="/register" className="text-blue-500 hover:underline">
                  Cadastre-se
                </a>
              </p> */}
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
