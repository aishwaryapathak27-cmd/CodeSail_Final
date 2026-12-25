import {Navigate,Route,Routes} from 'react-router-dom';import {useEffect,useState} from 'react';
import {api} from './services/apiClient';import {AppLayout} from './layouts/AppLayout';import {Login} from './pages/Login';import {Dashboard,GenericPage} from './pages/Dashboard';import {Practice} from './pages/Practice';import {IDE} from './pages/IDE';import {QuestionBank} from './pages/QuestionBank';import {AIGenerator} from './pages/AIGenerator';import {CreateQuestion} from './pages/CreateQuestion';import {ApiResponse,Role,User} from './types';

const home=(role:Role)=>`/${role.toLowerCase()}/dashboard`;
const generic=(title:string,role:Role)=><GenericPage title={title} subtitle="Manage this CodeSail workspace with live API-backed data." role={role}/>;
// Guard: must be logged in, and must have the right role for this page.
function RolePage({role,user,onLogout,children}:{role:Role;user:User|null;onLogout:()=>void;children:React.ReactNode}){
  if(!user)return <Navigate to="/login" replace/>;
  if(user.role!==role)return <Navigate to={home(user.role)} replace/>;
  return <AppLayout user={user} onLogout={onLogout}>{children}</AppLayout>;
}

export default function App(){
  const [user,setUser]=useState<User|null>(null);
  const [checking,setChecking]=useState(()=>!!localStorage.getItem('codesail-token'));
  const [restoreError,setRestoreError]=useState('');

  const clearSession=()=>{
    localStorage.removeItem('codesail-token');
    localStorage.removeItem('codesail-user');
    setUser(null);
  };

  const logout=async()=>{
    try{await api('/auth/logout',{method:'POST'});}
    catch{/* log out locally even if the server is unreachable */}
    finally{clearSession();}
  };

  // Restore the session after a page refresh.
  useEffect(()=>{
    if(!localStorage.getItem('codesail-token'))return;
    api<ApiResponse<User>>('/auth/me')
      .then(res=>{if(res.data)setUser(res.data);else clearSession();})
      .catch(err=>{if(localStorage.getItem('codesail-token'))setRestoreError(err instanceof Error?err.message:'Request failed');})
      .finally(()=>setChecking(false));
  },[]);

  // apiClient fires this when the server rejects the token.
  useEffect(()=>{
    window.addEventListener('codesail-unauthorized',clearSession);
    return ()=>window.removeEventListener('codesail-unauthorized',clearSession);
  },[]);

  if(checking)return <p className="p-8 text-center text-slate-500">Checking your session...</p>;
  if(restoreError)return <div className="p-8 text-center"><p>Could not reach the server: {restoreError}</p><button className="mt-3 underline" onClick={()=>location.reload()}>Try again</button></div>;

  return <Routes><Route path="/login" element={user?<Navigate to={home(user.role)} replace/>:<Login onLogin={setUser}/>}/><Route path="/" element={<Navigate to={user?home(user.role):'/login'} replace/>}/><Route path="/student/dashboard" element={<RolePage role="STUDENT" user={user} onLogout={logout}><Dashboard user={user!}/></RolePage>}/><Route path="/student/practice" element={<RolePage role="STUDENT" user={user} onLogout={logout}><Practice/></RolePage>}/><Route path="/student/ide" element={<RolePage role="STUDENT" user={user} onLogout={logout}><IDE mode="solve"/></RolePage>}/><Route path="/student/ide/practice" element={<RolePage role="STUDENT" user={user} onLogout={logout}><IDE mode="practice"/></RolePage>}/>{['assignments','submissions','progress','profile'].map(x=><Route key={x} path={`/student/${x}`} element={<RolePage role="STUDENT" user={user} onLogout={logout}>{generic(x[0].toUpperCase()+x.slice(1),'STUDENT')}</RolePage>}/>)}<Route path="/faculty/dashboard" element={<RolePage role="FACULTY" user={user} onLogout={logout}><Dashboard user={user!}/></RolePage>}/><Route path="/faculty/questions" element={<RolePage role="FACULTY" user={user} onLogout={logout}><QuestionBank/></RolePage>}/><Route path="/faculty/questions/create" element={<RolePage role="FACULTY" user={user} onLogout={logout}><CreateQuestion/></RolePage>}/><Route path="/faculty/question-generator" element={<RolePage role="FACULTY" user={user} onLogout={logout}><AIGenerator/></RolePage>}/>{['assessments','submissions','analytics','profile'].map(x=><Route key={x} path={`/faculty/${x}`} element={<RolePage role="FACULTY" user={user} onLogout={logout}>{generic(x[0].toUpperCase()+x.slice(1),'FACULTY')}</RolePage>}/>)}{['dashboard','users','batches','questions','assessments','analytics','activity','profile'].map(x=><Route key={x} path={`/admin/${x}`} element={<RolePage role="ADMIN" user={user} onLogout={logout}>{x==='dashboard'?<Dashboard user={user!}/>:generic(x[0].toUpperCase()+x.slice(1),'ADMIN')}</RolePage>}/>)}<Route path="*" element={<Navigate to="/" replace/>}/></Routes>}
