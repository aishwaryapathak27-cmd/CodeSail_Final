import { IDEWorkspace } from '../components/IDEWorkspace';
export function IDE({ mode = 'solve' }: { mode?: 'solve' | 'practice' }) { return <IDEWorkspace mode={mode}/>; }
