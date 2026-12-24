import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import Editor from '@monaco-editor/react';

import {
  ArrowLeft,
  Circle,
  Code2,
  FileCode2,
  Folder,
  FolderPlus,
  FilePlus,
  ChevronRight,
  ChevronDown,
  Play,
  RotateCcw,
  Send,
  Terminal,
  Pencil,
  Trash2,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  Square,
} from 'lucide-react';

import { Link } from 'react-router-dom';
import { CPP_STARTER_CODE } from '../data/cppStarter';

type Props = {
  mode: 'solve' | 'practice';
};

type FileEntry = {
  path: string;
};

type ServerMessage = {
  type: string;
  message?: string;
  data?: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number | null;
  signal?: string | null;
};

const sampleProblem = {
  title: 'Binary Search',
  difficulty: 'Easy',
  description:
    'Given a sorted array of integers and a target value, return the index of the target if it exists. Otherwise, return -1.',
  input: 'A sorted integer array and a target integer.',
  constraints: '1 ≤ n ≤ 10⁵',
  example: 'arr = [1, 3, 5, 7, 9]\ntarget = 7\noutput = 3',
};

export function IDEWorkspace({ mode }: Props) {
  const isSolve = mode === 'solve';

  // --------------------------------------------------
  // EDITOR CONTROLS
  // --------------------------------------------------

  const [isEditorMinimized, setIsEditorMinimized] = useState(false);
  const [isEditorMaximized, setIsEditorMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // --------------------------------------------------
  // THEME
  // --------------------------------------------------

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const savedTheme = localStorage.getItem(`codesail-theme-${mode}`);

    return savedTheme === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    localStorage.setItem(`codesail-theme-${mode}`, theme);
  }, [theme, mode]);

  // --------------------------------------------------
  // FULLSCREEN
  // --------------------------------------------------

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch (error) {
      console.error('Fullscreen error:', error);
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener(
        'fullscreenchange',
        handleFullscreenChange
      );
    };
  }, []);

  // --------------------------------------------------
  // TERMINAL AND EXECUTION STATES
  // --------------------------------------------------

  const [activeTab, setActiveTab] = useState<'terminal' | 'tests'>('terminal');

  const [running, setRunning] = useState(false);
  const [language, setLanguage] = useState('cpp');

  const [output, setOutput] = useState(
    'Your program output will appear here.'
  );

  const [terminalInput, setTerminalInput] = useState('');
  const [processReady, setProcessReady] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);

  // Close execution connection when component unmounts.
  useEffect(() => {
    return () => {
      const socket = socketRef.current;

      if (socket) {
        socket.close();
        socketRef.current = null;
      }
    };
  }, []);

  // --------------------------------------------------
  // FILE AND FOLDER MANAGEMENT
  // --------------------------------------------------

  const [folders, setFolders] = useState<string[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(`codesail-folders-${mode}`) || '[]'
      );
    } catch {
      return [];
    }
  });

  const [files, setFiles] = useState<FileEntry[]>(() => {
    try {
      const saved = localStorage.getItem(`codesail-files-${mode}`);

      return saved
        ? JSON.parse(saved)
        : [
            { path: 'main.cpp' },
            { path: 'utils.h' },
            { path: 'test_main.cpp' },
          ];
    } catch {
      return [{ path: 'main.cpp' }];
    }
  });

  const [fileContents, setFileContents] = useState<Record<string, string>>(
    () => {
      try {
        return JSON.parse(
          localStorage.getItem(`codesail-contents-${mode}`) || '{}'
        );
      } catch {
        return {};
      }
    }
  );

  const [activeFile, setActiveFile] = useState('main.cpp');
  const [selectedFolder, setSelectedFolder] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<string[]>([]);

  // --------------------------------------------------
  // PERSIST PROJECT STRUCTURE
  // --------------------------------------------------

  useEffect(() => {
    localStorage.setItem(
      `codesail-folders-${mode}`,
      JSON.stringify(folders)
    );
  }, [folders, mode]);

  useEffect(() => {
    localStorage.setItem(
      `codesail-files-${mode}`,
      JSON.stringify(files)
    );
  }, [files, mode]);

  useEffect(() => {
    localStorage.setItem(
      `codesail-contents-${mode}`,
      JSON.stringify(fileContents)
    );
  }, [fileContents, mode]);

  // --------------------------------------------------
  // INITIALIZE ACTIVE FILE
  // --------------------------------------------------

  useEffect(() => {
    if (activeFile && fileContents[activeFile] === undefined) {
      setFileContents((prev) => ({
        ...prev,
        [activeFile]:
          activeFile === 'main.cpp' ? CPP_STARTER_CODE : '',
      }));
    }
  }, [activeFile, fileContents]);

  const code = fileContents[activeFile] ?? '';

  // --------------------------------------------------
  // CREATE FOLDER
  // --------------------------------------------------

  const createFolder = (parent = '') => {
    const name = window.prompt('Enter folder name:');

    if (!name?.trim()) return;

    const folderName = name.trim();

    const path = parent
      ? `${parent}/${folderName}`
      : folderName;

    if (folders.includes(path) || files.some((file) => file.path === path)) {
      alert('Folder already exists!');
      return;
    }

    setFolders((prev) => [...prev, path]);

    if (parent) {
      setExpandedFolders((prev) =>
        prev.includes(parent) ? prev : [...prev, parent]
      );
    }
  };

  // --------------------------------------------------
  // CREATE FILE
  // --------------------------------------------------

  const createFile = (parent = '') => {
    const name = window.prompt('Enter file name:');

    if (!name?.trim()) return;

    const fileName = name.trim();

    if (fileName.includes('/') || fileName.includes('\\')) {
      alert('Please enter a file name without folder paths.');
      return;
    }

    const path = parent
      ? `${parent}/${fileName}`
      : fileName;

    if (
      files.some((file) => file.path === path) ||
      folders.includes(path)
    ) {
      alert('A file or folder with this name already exists!');
      return;
    }

    setFiles((prev) => [...prev, { path }]);

    setFileContents((prev) => ({
      ...prev,
      [path]: '',
    }));

    setActiveFile(path);
  };

  // --------------------------------------------------
  // RENAME FILE
  // --------------------------------------------------

  const renameFile = (oldPath: string) => {
    const parts = oldPath.split('/');
    const oldName = parts.pop() || '';

    const newName = window.prompt('Rename file:', oldName);

    if (!newName?.trim()) return;

    const cleanName = newName.trim();

    if (cleanName.includes('/') || cleanName.includes('\\')) {
      alert('Please enter a file name without folder paths.');
      return;
    }

    const newPath = parts.length
      ? `${parts.join('/')}/${cleanName}`
      : cleanName;

    if (
      files.some((file) => file.path === newPath) ||
      folders.includes(newPath)
    ) {
      alert('Name already exists!');
      return;
    }

    setFiles((prev) =>
      prev.map((file) =>
        file.path === oldPath ? { path: newPath } : file
      )
    );

    setFileContents((prev) => {
      const updated = { ...prev };

      updated[newPath] = updated[oldPath] ?? '';
      delete updated[oldPath];

      return updated;
    });

    if (activeFile === oldPath) {
      setActiveFile(newPath);
    }
  };

  // --------------------------------------------------
  // DELETE FILE
  // --------------------------------------------------

  const deleteFile = (path: string) => {
    if (!window.confirm(`Delete ${path}?`)) return;

    setFiles((prev) =>
      prev.filter((file) => file.path !== path)
    );

    setFileContents((prev) => {
      const updated = { ...prev };
      delete updated[path];
      return updated;
    });

    if (activeFile === path) {
      setActiveFile('main.cpp');
    }
  };

  // --------------------------------------------------
  // RENAME FOLDER
  // --------------------------------------------------

  const renameFolder = (oldPath: string) => {
    const parts = oldPath.split('/');
    const oldName = parts.pop() || '';

    const newName = window.prompt('Rename folder:', oldName);

    if (!newName?.trim()) return;

    const cleanName = newName.trim();

    if (cleanName.includes('/') || cleanName.includes('\\')) {
      alert('Please enter a folder name without folder paths.');
      return;
    }

    const parent = parts.join('/');

    const newPath = parent
      ? `${parent}/${cleanName}`
      : cleanName;

    if (
      folders.includes(newPath) ||
      files.some((file) => file.path === newPath)
    ) {
      alert('Folder already exists!');
      return;
    }

    const updatePath = (path: string) =>
      path === oldPath
        ? newPath
        : path.startsWith(oldPath + '/')
          ? newPath + path.slice(oldPath.length)
          : path;

    setFolders((prev) => [...new Set(prev.map(updatePath))]);

    setFiles((prev) =>
      prev.map((file) => ({
        path: updatePath(file.path),
      }))
    );

    setFileContents((prev) => {
      const updated: Record<string, string> = {};

      Object.entries(prev).forEach(([path, content]) => {
        updated[updatePath(path)] = content;
      });

      return updated;
    });

    setExpandedFolders((prev) => prev.map(updatePath));
    setSelectedFolder((prev) => updatePath(prev));
    setActiveFile((prev) => updatePath(prev));
  };

  // --------------------------------------------------
  // DELETE FOLDER
  // --------------------------------------------------

  const deleteFolder = (path: string) => {
    if (
      !window.confirm(
        `Delete folder "${path}" and all its contents?`
      )
    ) {
      return;
    }

    const belongsToFolder = (item: string) =>
      item === path || item.startsWith(path + '/');

    setFolders((prev) =>
      prev.filter((folder) => !belongsToFolder(folder))
    );

    setFiles((prev) =>
      prev.filter((file) => !belongsToFolder(file.path))
    );

    setFileContents((prev) => {
      const updated = { ...prev };

      Object.keys(updated).forEach((key) => {
        if (belongsToFolder(key)) {
          delete updated[key];
        }
      });

      return updated;
    });

    setExpandedFolders((prev) =>
      prev.filter((folder) => !belongsToFolder(folder))
    );

    setSelectedFolder('');

    if (belongsToFolder(activeFile)) {
      setActiveFile('main.cpp');
    }
  };

  // --------------------------------------------------
  // FOLDER EXPAND / COLLAPSE
  // --------------------------------------------------

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) =>
      prev.includes(path)
        ? prev.filter((item) => item !== path)
        : [...prev, path]
    );

    setSelectedFolder(path);
  };

  // --------------------------------------------------
  // EDITOR LANGUAGE
  // --------------------------------------------------

  const languageLabel = useMemo(
    () =>
      ({
        cpp: 'C++ 17',
        python: 'Python 3',
        java: 'Java 17',
        javascript: 'JavaScript',
      })[language] ?? 'C++ 17',
    [language]
  );

  // --------------------------------------------------
  // RUN CODE
  // --------------------------------------------------

  const runCode = () => {
    if (!code.trim()) {
      setOutput('ERROR: Your code editor is empty.');
      setActiveTab('terminal');
      return;
    }

    if (language !== 'cpp') {
      setOutput(
        'Interactive execution is currently supported for C++ only.'
      );
      setActiveTab('terminal');
      return;
    }

    // Close any previous connection.
    const previousSocket = socketRef.current;

    if (previousSocket) {
      socketRef.current = null;
      previousSocket.close();
    }

    const token = localStorage.getItem('codesail-token');

    if (!token) {
      setOutput('Please login before executing code.');
      setActiveTab('terminal');
      return;
    }

    setRunning(true);
    setProcessReady(false);
    setTerminalInput('');
    setActiveTab('terminal');
    setOutput('Connecting to execution server...\n');

    const apiBase =
      import.meta.env.VITE_API_BASE_URL ||
      'http://localhost:4000/api';

    let wsAddress: URL;

    try {
      wsAddress = new URL(apiBase);

      wsAddress.protocol =
        wsAddress.protocol === 'https:' ? 'wss:' : 'ws:';

      wsAddress.pathname =
        wsAddress.pathname
          .replace(/\/api\/?$/, '')
          .replace(/\/$/, '') + '/ws/execute';

      wsAddress.search = '';
      wsAddress.hash = '';
    } catch {
      setOutput('Invalid backend URL. Check VITE_API_BASE_URL.');
      setRunning(false);
      return;
    }

    const socket = new WebSocket(wsAddress.toString());

    socketRef.current = socket;

    // --------------------------------------------------
    // WEBSOCKET CONNECTED
    // --------------------------------------------------

    socket.onopen = () => {
      if (socketRef.current !== socket) return;

      socket.send(
        JSON.stringify({
          type: 'start',
          token,
          sourceCode: code,
          language,
        })
      );

      setOutput('Connected. Compiling your code...\n');
    };

    // --------------------------------------------------
    // SERVER MESSAGES
    // --------------------------------------------------

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as ServerMessage;

        switch (message.type) {
          case 'status': {
            setOutput(
              (prev) =>
                prev +
                '\n' +
                (message.message || 'Processing...') +
                '\n'
            );
            break;
          }

          case 'ready': {
            setProcessReady(true);

            setOutput(
              (prev) =>
                prev +
                '\nProgram ready. Enter your input below.\n'
            );
            break;
          }

          case 'stdout': {
            setOutput((prev) => prev + (message.data || ''));
            break;
          }

          case 'stderr': {
            setOutput(
              (prev) =>
                prev +
                '\n\n[STDERR / RUNTIME DIAGNOSTIC]\n' +
                (message.data || '')
            );
            break;
          }

          // --------------------------------------------------
          // COMPILATION ERROR
          // --------------------------------------------------

          case 'compile_error': {
            setOutput(
              (prev) =>
                prev +
                '\n\n========== COMPILATION ERROR ==========\n' +
                (message.stderr || '') +
                (message.stdout || '') +
                (message.message || '') +
                '\n=======================================\n'
            );

            setRunning(false);
            setProcessReady(false);

            if (socketRef.current === socket) {
              socketRef.current = null;
            }

            socket.close();
            break;
          }

          // --------------------------------------------------
          // EXECUTION ERROR
          // --------------------------------------------------

          case 'error': {
            setOutput(
              (prev) =>
                prev +
                '\n\n========== EXECUTION ERROR ==========\n' +
                (message.message || 'Unknown execution error') +
                '\n=====================================\n'
            );

            setRunning(false);
            setProcessReady(false);

            if (socketRef.current === socket) {
              socketRef.current = null;
            }

            socket.close();
            break;
          }

          // --------------------------------------------------
          // USER STOPPED EXECUTION
          // --------------------------------------------------

          case 'terminated': {
            setOutput(
              (prev) =>
                prev +
                '\n\n⏹ ' +
                (message.message || 'Execution stopped by user.') +
                '\n'
            );

            setRunning(false);
            setProcessReady(false);

            if (socketRef.current === socket) {
              socketRef.current = null;
            }

            break;
          }

          // --------------------------------------------------
          // PROGRAM EXIT
          // --------------------------------------------------

          case 'exit': {
            if (message.exitCode === 0) {
              setOutput(
                (prev) =>
                  prev +
                  '\n\n✓ Program completed successfully. Exit code: 0'
              );
            } else {
              setOutput(
                (prev) =>
                  prev +
                  `\n\n✗ Program terminated with an error. Exit code: ${
                    message.exitCode ?? 'N/A'
                  }`
              );
            }

            if (message.signal) {
              setOutput(
                (prev) =>
                  prev +
                  `\nTermination signal: ${message.signal}`
              );
            }

            setRunning(false);
            setProcessReady(false);

            if (socketRef.current === socket) {
              socketRef.current = null;
            }

            break;
          }

          default: {
            console.warn('Unknown server message:', message);
          }
        }
      } catch (error) {
        console.error('WebSocket message parsing error:', error);

        setOutput(
          (prev) => prev + '\nUnable to read server response.'
        );
      }
    };

    // --------------------------------------------------
    // WEBSOCKET ERROR
    // --------------------------------------------------

    socket.onerror = () => {
      setOutput(
        (prev) =>
          prev +
          '\n\nConnection error. Check whether your backend is running.'
      );

      setRunning(false);
      setProcessReady(false);
    };

    // --------------------------------------------------
    // WEBSOCKET CLOSED
    // --------------------------------------------------

    socket.onclose = () => {
      setRunning(false);
      setProcessReady(false);

      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  };

  // --------------------------------------------------
  // STOP CODE
  // --------------------------------------------------

  const stopCode = () => {
    const socket = socketRef.current;

    if (!socket) {
      setRunning(false);
      setProcessReady(false);
      return;
    }

    if (socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: 'stop',
        })
      );

      setOutput(
        (prev) =>
          prev + '\n\n⏹ Sending termination request to the server...\n'
      );

      setProcessReady(false);

      // Keep the socket open briefly so the server can send
      // the termination confirmation.
      return;
    }

    if (socket.readyState === WebSocket.CONNECTING) {
      socket.close();
      socketRef.current = null;

      setOutput(
        (prev) =>
          prev + '\n\n⏹ Connection cancelled before execution started.\n'
      );
    }

    setRunning(false);
    setProcessReady(false);
  };

  // --------------------------------------------------
  // SEND INTERACTIVE TERMINAL INPUT
  // --------------------------------------------------

  const sendTerminalInput = () => {
    const socket = socketRef.current;

    if (
      !socket ||
      socket.readyState !== WebSocket.OPEN ||
      !processReady
    ) {
      return;
    }

    socket.send(
      JSON.stringify({
        type: 'input',
        data: terminalInput + '\n',
      })
    );

    setOutput((prev) => prev + terminalInput + '\n');

    setTerminalInput('');
  };

  // --------------------------------------------------
  // RESET EDITOR
  // --------------------------------------------------

  const reset = () => {
    if (!window.confirm('Reset the current file?')) return;

    setFileContents((prev) => ({
      ...prev,
      [activeFile]:
        language === 'cpp' ? CPP_STARTER_CODE : '',
    }));
  };

  // --------------------------------------------------
  // RENDER EXPLORER ENTRIES
  // --------------------------------------------------

  const renderExplorer = (
    parent = '',
    depth = 0
  ): ReactNode => {
    const childFolders = folders.filter((folder) => {
      const parts = folder.split('/');

      return (
        parts.length === depth + 1 &&
        parts.slice(0, -1).join('/') === parent
      );
    });

    const childFiles = files.filter((file) => {
      const parts = file.path.split('/');

      return (
        parts.length === depth + 1 &&
        parts.slice(0, -1).join('/') === parent
      );
    });

    return (
      <>
        {childFolders.map((folder) => {
          const name = folder.split('/').pop() || folder;
          const expanded = expandedFolders.includes(folder);

          return (
            <div key={folder}>
              <div
                className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-sm hover:bg-slate-50 ${
                  selectedFolder === folder ? 'bg-blue-50' : ''
                }`}
                style={{
                  paddingLeft: `${depth * 12 + 8}px`,
                }}
              >
                <button
                  onClick={() => toggleFolder(folder)}
                  className="flex min-w-0 flex-1 items-center gap-1 text-left"
                >
                  {expanded ? (
                    <ChevronDown size={14} />
                  ) : (
                    <ChevronRight size={14} />
                  )}

                  <Folder
                    size={16}
                    className="shrink-0 text-amber-500"
                  />

                  <span className="truncate text-slate-700">
                    {name}
                  </span>
                </button>

                <button
                  title="New File"
                  onClick={() => createFile(folder)}
                  className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                >
                  <FilePlus size={14} />
                </button>

                <button
                  title="New Folder"
                  onClick={() => createFolder(folder)}
                  className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                >
                  <FolderPlus size={14} />
                </button>

                <button
                  title="Rename Folder"
                  onClick={() => renameFolder(folder)}
                  className="rounded p-1 text-slate-400 hover:text-blue-600"
                >
                  <Pencil size={13} />
                </button>

                <button
                  title="Delete Folder"
                  onClick={() => deleteFolder(folder)}
                  className="rounded p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              {expanded && renderExplorer(folder, depth + 1)}
            </div>
          );
        })}

        {childFiles.map((file) => {
          const name = file.path.split('/').pop();

          return (
            <div
              key={file.path}
              className={`group flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${
                activeFile === file.path
                  ? 'bg-blue-50 font-semibold text-blue-700'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
              style={{
                paddingLeft: `${depth * 12 + 25}px`,
              }}
            >
              <button
                onClick={() => setActiveFile(file.path)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <FileCode2 size={15} className="shrink-0" />

                <span className="truncate">{name}</span>
              </button>

              <button
                title="Rename File"
                onClick={() => renameFile(file.path)}
                className="rounded p-1 text-slate-400 hover:text-blue-600"
              >
                <Pencil size={13} />
              </button>

              <button
                title="Delete File"
                onClick={() => deleteFile(file.path)}
                className="rounded p-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 size={13} />
              </button>
            </div>
          );
        })}
      </>
    );
  };

  // --------------------------------------------------
  // MAIN UI
  // --------------------------------------------------

  return (
    <section className="-mx-6 -my-7 flex min-h-[calc(100vh-64px)] flex-col overflow-hidden bg-[#f5f7fa]">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex items-center gap-3">
          <Link
            to="/student/practice"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <ArrowLeft size={18} />
          </Link>

          <div>
            <div className="flex items-center gap-2">

              {/* THEME SWITCHER */}

              <button
                onClick={() =>
                  setTheme((prev) =>
                    prev === 'dark' ? 'light' : 'dark'
                  )
                }
                title={
                  theme === 'dark'
                    ? 'Switch to Light Theme'
                    : 'Switch to Dark Theme'
                }
                className="rounded-lg border border-slate-200 p-2.5 text-slate-600 transition hover:bg-slate-100"
              >
                {theme === 'dark' ? (
                  <Sun size={17} />
                ) : (
                  <Moon size={17} />
                )}
              </button>

              {/* FULLSCREEN BUTTON */}

              <button
                onClick={toggleFullscreen}
                title={
                  isFullscreen
                    ? 'Exit Fullscreen'
                    : 'Enter Fullscreen'
                }
                className="rounded-lg border border-slate-200 p-2.5 text-slate-600 transition hover:bg-slate-100"
              >
                {isFullscreen ? (
                  <Minimize2 size={17} />
                ) : (
                  <Maximize2 size={17} />
                )}
              </button>

              <h1 className="text-base font-bold text-slate-900">
                {isSolve
                  ? sampleProblem.title
                  : 'Personal Coding Workspace'}
              </h1>

              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                {isSolve ? 'ASSIGNMENT MODE' : 'FREE PRACTICE'}
              </span>
            </div>

            <p className="mt-0.5 text-xs text-slate-500">
              {isSolve
                ? 'Solve the selected challenge and submit your solution.'
                : 'Experiment, build, and practice at your own pace.'}
            </p>
          </div>
        </div>

        {/* TOOLBAR */}

        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="cpp">C++ 17</option>
            <option value="python">Python 3</option>
            <option value="java">Java 17</option>
            <option value="javascript">JavaScript</option>
          </select>

          <button
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw size={15} />
            Reset
          </button>

          {/* RUN */}

          <button
            onClick={runCode}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play size={15} />
            {running ? 'Running' : 'Run Code'}
          </button>

          {/* STOP */}

          <button
            onClick={stopCode}
            disabled={!running}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Square size={15} />
            Stop
          </button>

          {/* SUBMIT */}

          {isSolve && (
            <button
              onClick={() => {
                setActiveTab('terminal');

                setOutput(
                  'Submission UI is ready. Connect this action to the existing submission API.'
                );
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              <Send size={15} />
              Submit
            </button>
          )}
        </div>
      </div>

      {/* MAIN LAYOUT */}

      <div
        className={`grid min-h-0 flex-1 gap-3 p-3 ${
          isSolve
            ? 'xl:grid-cols-[240px_minmax(360px,1fr)_340px]'
            : 'xl:grid-cols-[240px_minmax(360px,1fr)]'
        }`}
      >

        {/* EXPLORER */}

        <aside className="overflow-auto rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-3">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Explorer
            </span>

            <div className="flex gap-1">
              <button
                title="New File"
                onClick={() => createFile(selectedFolder)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
              >
                <FilePlus size={17} />
              </button>

              <button
                title="New Folder"
                onClick={() => createFolder(selectedFolder)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
              >
                <FolderPlus size={17} />
              </button>
            </div>
          </div>

          <div className="px-2 py-3">
            <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Project Files
            </p>

            {renderExplorer()}

            {folders.length === 0 && files.length === 0 && (
              <p className="px-2 py-4 text-xs text-slate-400">
                Your workspace is empty. Create a file or folder to begin.
              </p>
            )}
          </div>

          <div className="mx-3 mt-2 rounded-lg bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Code2 size={14} />
              CodeSail IDE
            </div>

            <p className="mt-1 text-[11px] leading-5 text-slate-400">
              Your workspace is saved in this browser.
            </p>
          </div>
        </aside>

        {/* CODE EDITOR */}

        <div
          className={`flex min-w-0 flex-col overflow-hidden border border-slate-200 bg-white transition-all duration-300 ${
            isEditorMaximized
              ? 'fixed inset-0 z-[110] h-screen w-screen rounded-none'
              : isEditorMinimized
                ? 'relative h-auto min-h-0 rounded-xl'
                : 'relative min-h-[620px] rounded-xl'
          }`}
        >
          {/* EDITOR HEADER */}

          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-700">
              <FileCode2
                size={16}
                className="shrink-0 text-blue-600"
              />

              <span className="truncate">{activeFile}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">
                {languageLabel}
              </span>

              {/* MINIMIZE / RESTORE */}

              <button
                onClick={() => {
                  setIsEditorMinimized((prev) => !prev);
                  setIsEditorMaximized(false);
                }}
                title={
                  isEditorMinimized
                    ? 'Restore Editor'
                    : 'Minimize Editor'
                }
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
              >
                {isEditorMinimized ? (
                  <Maximize2 size={16} />
                ) : (
                  <Minimize2 size={16} />
                )}
              </button>

              {/* MAXIMIZE / RESTORE */}

              <button
                onClick={() => {
                  setIsEditorMaximized((prev) => !prev);
                  setIsEditorMinimized(false);
                }}
                title={
                  isEditorMaximized
                    ? 'Restore Size'
                    : 'Maximize Editor'
                }
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
              >
                {isEditorMaximized ? (
                  <Minimize2 size={16} />
                ) : (
                  <Maximize2 size={16} />
                )}
              </button>
            </div>
          </div>

          {/* EDITOR AND TERMINAL */}

          {!isEditorMinimized && (
            <>
              {/* MONACO EDITOR */}

              <div
                className={`min-h-[350px] flex-1 ${
                  theme === 'dark'
                    ? 'bg-[#1e1e1e]'
                    : 'bg-white'
                }`}
              >
                <Editor
                  height="100%"
                  language={language}
                  theme={theme === 'dark' ? 'vs-dark' : 'vs'}
                  value={code}
                  onChange={(value) => {
                    setFileContents((prev) => ({
                      ...prev,
                      [activeFile]: value ?? '',
                    }));
                  }}
                  loading={
                    <div className="p-5 text-sm text-slate-400">
                      Loading code editor…
                    </div>
                  }
                  options={{
                    fontSize: 14,
                    minimap: { enabled: false },
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                    tabSize: 4,
                    padding: { top: 16 },
                    fontFamily: 'JetBrains Mono, Consolas, monospace',
                  }}
                />
              </div>

              {/* TERMINAL */}

              <div className="border-t border-slate-200 bg-white">
                <div className="flex items-center gap-1 border-b border-slate-100 px-3">

                  {/* TERMINAL TAB */}

                  <button
                    onClick={() => setActiveTab('terminal')}
                    className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold ${
                      activeTab === 'terminal'
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-500'
                    }`}
                  >
                    <Terminal size={14} />
                    Terminal
                  </button>

                  {/* TEST RESULTS TAB */}

                  <button
                    onClick={() => setActiveTab('tests')}
                    className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold ${
                      activeTab === 'tests'
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-500'
                    }`}
                  >
                    Test Results
                  </button>
                </div>

                {/* TERMINAL OUTPUT */}

                <div
                  className={`h-28 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-6 ${
                    theme === 'dark'
                      ? 'bg-[#101827] text-slate-300'
                      : 'bg-slate-50 text-slate-800'
                  }`}
                >
                  {activeTab === 'terminal'
                    ? output
                    : 'Run your code to view test results here.'}
                </div>

                {/* INTERACTIVE TERMINAL INPUT */}

                {activeTab === 'terminal' && (
                  <div
                    className={`flex items-center gap-2 border-t p-3 ${
                      theme === 'dark'
                        ? 'border-slate-700 bg-[#101827]'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <span className="font-mono text-xs text-green-500">
                      &gt;
                    </span>

                    <input
                      type="text"
                      value={terminalInput}
                      onChange={(e) =>
                        setTerminalInput(e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          sendTerminalInput();
                        }
                      }}
                      disabled={!processReady}
                      placeholder={
                        processReady
                          ? 'Enter input and press Enter...'
                          : 'Run your C++ code to enable input...'
                      }
                      className={`flex-1 bg-transparent text-xs font-mono outline-none ${
                        theme === 'dark'
                          ? 'text-white placeholder:text-slate-500'
                          : 'text-slate-800 placeholder:text-slate-400'
                      }`}
                    />

                    <button
                      onClick={sendTerminalInput}
                      disabled={!processReady}
                      className="rounded-md bg-blue-600 px-3 py-1.5 text-xs text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Send
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* PROBLEM PANEL */}

        {isSolve && (
          <aside className="overflow-auto rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-slate-900">
                  Problem
                </h2>

                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase text-emerald-700">
                  {sampleProblem.difficulty}
                </span>
              </div>

              <h3 className="mt-5 text-sm font-semibold text-slate-800">
                Description
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                {sampleProblem.description}
              </p>

              <h3 className="mt-5 text-sm font-semibold text-slate-800">
                Input Format
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                {sampleProblem.input}
              </p>

              <h3 className="mt-5 text-sm font-semibold text-slate-800">
                Constraints
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                {sampleProblem.constraints}
              </p>

              <h3 className="mt-5 text-sm font-semibold text-slate-800">
                Example
              </h3>

              <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                {sampleProblem.example}
              </pre>

              <div className="mt-5 flex items-center gap-2 text-xs text-slate-400">
                <Circle size={13} />
                0 / 3 sample tests passed
              </div>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}