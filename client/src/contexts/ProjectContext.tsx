import { createContext, useCallback, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";

interface Project {
  id: number;
  code: string;
  name: string;
  description: string | null;
  enabledModules: string;
  pmAccessModules?: string | null;
  active: number;
}

interface ProjectContextType {
  projects: Project[];
  canSeeAllProjects: boolean;
  activeProject: Project | null;
  setActiveProjectId: (id: number | null) => void;
  isAllProjects: boolean;
  loading: boolean;
}

const ProjectContext = createContext<ProjectContextType>({
  projects: [],
  canSeeAllProjects: false,
  activeProject: null,
  setActiveProjectId: () => {},
  isAllProjects: false,
  loading: true,
});

const PROJECT_STORAGE_KEY = "active-project-id";

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const utils = trpc.useUtils();
  const userId = user?.id ?? null;
  // projects.list has no user input in its query key. Never expose the previous
  // session's cached list, including on the very first render after login.
  const [queryOwnerId, setQueryOwnerId] = useState<number | null>(null);
  const previousUserId = useRef<number | null | undefined>(undefined);
  const sessionReady = !!user && !authLoading && queryOwnerId === userId;
  const canSeeAllProjects = sessionReady && (user.role === "admin" || user.role === "dono_obra");
  const { data, isLoading } = trpc.projects.list.useQuery(undefined, { enabled: sessionReady });
  const projects = sessionReady ? data ?? [] : [];
  const loading = authLoading || (!!user && (!sessionReady || isLoading));

  const [activeProjectId, setStoredActiveProjectId] = useState<number | null>(() => {
    const saved = localStorage.getItem(PROJECT_STORAGE_KEY);
    const id = saved ? Number(saved) : null;
    return id !== null && Number.isSafeInteger(id) && id > 0 ? id : null;
  });

  const setActiveProjectId = useCallback((id: number | null) => {
    if (id !== null) localStorage.setItem(PROJECT_STORAGE_KEY, id.toString());
    else localStorage.removeItem(PROJECT_STORAGE_KEY);
    setStoredActiveProjectId(id);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    if ((previousUserId.current !== undefined && previousUserId.current !== userId) || userId === null) setActiveProjectId(null);
    previousUserId.current = userId;
    setQueryOwnerId(null);
    // Cancel in-flight work before resetting so a late response from the old
    // account cannot repopulate the cache for the new account.
    void (async () => {
      await utils.projects.list.cancel();
      if (cancelled) return;
      await utils.projects.list.reset();
      if (!cancelled) setQueryOwnerId(userId);
    })();
    return () => { cancelled = true; };
  }, [userId, authLoading, utils, setActiveProjectId]);

  useEffect(() => {
    if (!sessionReady || isLoading) return;
    if (projects.length === 0) {
      if (activeProjectId !== null) setActiveProjectId(null);
      return;
    }
    if ((activeProjectId === null && !canSeeAllProjects)
      || (activeProjectId !== null && !projects.some(project => project.id === activeProjectId))) {
      setActiveProjectId(canSeeAllProjects ? null : projects[0].id);
    }
  }, [projects, sessionReady, isLoading, canSeeAllProjects, activeProjectId, setActiveProjectId]);

  const activeProject = sessionReady && !loading && activeProjectId !== null
    ? projects.find(project => project.id === activeProjectId) ?? null
    : null;
  // An empty list is not an authorized portfolio. Administrative/universal
  // routes deliberately do not require this project scope.
  const isAllProjects = !loading && projects.length > 0 && activeProjectId === null && canSeeAllProjects;

  return (
    <ProjectContext.Provider value={{
      projects,
      activeProject,
      canSeeAllProjects,
      setActiveProjectId,
      isAllProjects,
      loading,
    }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  return useContext(ProjectContext);
}
