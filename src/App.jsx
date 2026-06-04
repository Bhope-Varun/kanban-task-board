import React from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CheckCircle2,
  Circle,
  Clock3,
  GripVertical,
  Moon,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";

const STORAGE_KEY = "kanban-board-state";
const THEME_KEY = "kanban-board-theme";

const COLUMNS = [
  { id: "todo", title: "To Do", icon: Circle, accent: "#2563eb" },
  { id: "progress", title: "In Progress", icon: Clock3, accent: "#f59e0b" },
  { id: "done", title: "Done", icon: CheckCircle2, accent: "#10b981" },
];

const PRIORITIES = {
  high: { label: "High", className: "priority-high" },
  medium: { label: "Medium", className: "priority-medium" },
  low: { label: "Low", className: "priority-low" },
};

const starterBoard = {
  todo: [
    {
      id: "task-brief",
      text: "Review assignment requirements",
      priority: "high",
      createdAt: Date.now() - 30000,
    },
    {
      id: "task-demo",
      text: "Prepare 3-minute QA demo flow",
      priority: "medium",
      createdAt: Date.now() - 20000,
    },
  ],
  progress: [
    {
      id: "task-ui",
      text: "Polish board interactions and responsive states",
      priority: "high",
      createdAt: Date.now() - 10000,
    },
  ],
  done: [
    {
      id: "task-setup",
      text: "Create deploy-ready React project",
      priority: "low",
      createdAt: Date.now(),
    },
  ],
};

function getSavedBoard() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return starterBoard;
    const parsed = JSON.parse(saved);
    return COLUMNS.reduce((board, column) => {
      board[column.id] = Array.isArray(parsed[column.id]) ? parsed[column.id] : [];
      return board;
    }, {});
  } catch {
    return starterBoard;
  }
}

function findTaskLocation(board, taskId) {
  for (const column of COLUMNS) {
    const taskIndex = board[column.id].findIndex((task) => task.id === taskId);
    if (taskIndex !== -1) return { columnId: column.id, taskIndex };
  }
  return null;
}

function getTaskById(board, taskId) {
  const location = findTaskLocation(board, taskId);
  return location ? board[location.columnId][location.taskIndex] : null;
}

export default function App() {
  const [board, setBoard] = React.useState(getSavedBoard);
  const [taskText, setTaskText] = React.useState("");
  const [priority, setPriority] = React.useState("medium");
  const [search, setSearch] = React.useState("");
  const [activeTask, setActiveTask] = React.useState(null);
  const [theme, setTheme] = React.useState(
    () => localStorage.getItem(THEME_KEY) || "light",
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

  React.useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
  }, [board]);

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  function addTask(event) {
    event.preventDefault();
    const text = taskText.trim();
    if (!text) return;

    const task = {
      id: crypto.randomUUID(),
      text,
      priority,
      createdAt: Date.now(),
    };

    setBoard((current) => ({
      ...current,
      todo: [task, ...current.todo],
    }));
    setTaskText("");
    setPriority("medium");
  }

  function deleteTask(taskId) {
    setBoard((current) =>
      COLUMNS.reduce((nextBoard, column) => {
        nextBoard[column.id] = current[column.id].filter((task) => task.id !== taskId);
        return nextBoard;
      }, {}),
    );
  }

  function editTask(taskId, nextText) {
    const text = nextText.trim();
    if (!text) return;

    setBoard((current) =>
      COLUMNS.reduce((nextBoard, column) => {
        nextBoard[column.id] = current[column.id].map((task) =>
          task.id === taskId ? { ...task, text } : task,
        );
        return nextBoard;
      }, {}),
    );
  }

  function moveTaskToColumn(taskId, targetColumnId) {
    const targetExists = COLUMNS.some((column) => column.id === targetColumnId);
    const currentLocation = findTaskLocation(board, taskId);

    if (!targetExists || !currentLocation || currentLocation.columnId === targetColumnId) {
      return;
    }

    setBoard((current) => {
      const location = findTaskLocation(current, taskId);
      if (!location) return current;

      const sourceTasks = [...current[location.columnId]];
      const [movingTask] = sourceTasks.splice(location.taskIndex, 1);

      return {
        ...current,
        [location.columnId]: sourceTasks,
        [targetColumnId]: [movingTask, ...current[targetColumnId]],
      };
    });
  }

  function handleDragStart(event) {
    setActiveTask(getTaskById(board, event.active.id));
  }

  function handleDragEnd(event) {
    const { active, over } = event;
    setActiveTask(null);

    if (!over) return;

    const activeLocation = findTaskLocation(board, active.id);
    const overColumn = COLUMNS.find((column) => column.id === over.id);
    const overLocation = findTaskLocation(board, over.id);
    const targetColumnId = overColumn?.id ?? overLocation?.columnId;

    if (!activeLocation || !targetColumnId) return;

    setBoard((current) => {
      const sourceTasks = [...current[activeLocation.columnId]];
      const [movingTask] = sourceTasks.splice(activeLocation.taskIndex, 1);

      if (activeLocation.columnId === targetColumnId) {
        const targetIndex = overLocation?.taskIndex ?? sourceTasks.length;
        return {
          ...current,
          [targetColumnId]: arrayMove(
            current[targetColumnId],
            activeLocation.taskIndex,
            targetIndex,
          ),
        };
      }

      const targetTasks = [...current[targetColumnId]];
      const targetIndex = overLocation?.taskIndex ?? targetTasks.length;
      targetTasks.splice(targetIndex, 0, movingTask);

      return {
        ...current,
        [activeLocation.columnId]: sourceTasks,
        [targetColumnId]: targetTasks,
      };
    });
  }

  function clearCompletedTasks() {
    setBoard((current) => ({
      ...current,
      done: [],
    }));
  }

  const query = search.trim().toLowerCase();
  const visibleBoard = React.useMemo(
    () =>
      COLUMNS.reduce((filtered, column) => {
        filtered[column.id] = query
          ? board[column.id].filter((task) => task.text.toLowerCase().includes(query))
          : board[column.id];
        return filtered;
      }, {}),
    [board, query],
  );

  const stats = React.useMemo(() => {
    const allTasks = COLUMNS.flatMap((column) => board[column.id]);
    const total = allTasks.length;
    const completed = board.done.length;
    const highPriority = allTasks.filter((task) => task.priority === "high").length;
    const completion = total ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      completed,
      highPriority,
      active: board.progress.length,
      completion,
    };
  }, [board]);

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Project workspace</p>
            <h1>Kanban Board</h1>
          </div>
          <div className="stat-strip" aria-label="Board stats">
            <span>{stats.total} tasks</span>
            <span>{board.done.length} completed</span>
          </div>
          <button
            className="theme-toggle"
            type="button"
            aria-label="Toggle theme"
            onClick={() => setTheme((current) => (current === "light" ? "dark" : "light"))}
          >
            <span className="toggle-track" aria-hidden="true">
              <span className="toggle-thumb">
                {theme === "light" ? <Sun size={13} /> : <Moon size={13} />}
              </span>
            </span>
            <span>{theme === "light" ? "Light" : "Dark"}</span>
          </button>
        </header>

        <section className="insights" aria-label="Workflow insights">
          <article>
            <span>Completion</span>
            <strong>{stats.completion}%</strong>
            <div className="progress-track" aria-hidden="true">
              <div style={{ width: `${stats.completion}%` }} />
            </div>
          </article>
          <article>
            <span>Active work</span>
            <strong>{stats.active}</strong>
          </article>
          <article>
            <span>High priority</span>
            <strong>{stats.highPriority}</strong>
          </article>
          <button
            className="clear-completed"
            type="button"
            onClick={clearCompletedTasks}
            disabled={stats.completed === 0}
          >
            Clear completed
          </button>
        </section>

        <section className="controls" aria-label="Task controls">
          <form className="task-form" onSubmit={addTask}>
            <input
              aria-label="Task text"
              placeholder="Add a task..."
              value={taskText}
              onChange={(event) => setTaskText(event.target.value)}
            />
            <select
              aria-label="Priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <button type="submit" className="primary-action" aria-label="Add task">
              <Plus size={18} />
              <span>Add</span>
            </button>
          </form>

          <label className="search-box">
            <Search size={18} />
            <input
              aria-label="Search tasks"
              placeholder="Search tasks"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={16} />
              </button>
            )}
          </label>
        </section>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveTask(null)}
        >
          <section className="board" aria-label="Kanban board">
            {COLUMNS.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                tasks={visibleBoard[column.id]}
                allTaskIds={board[column.id].map((task) => task.id)}
                onDelete={deleteTask}
                onEdit={editTask}
                onStatusChange={moveTaskToColumn}
              />
            ))}
          </section>

          <DragOverlay>
            {activeTask ? (
              <TaskCard task={activeTask} isOverlay onDelete={() => {}} onEdit={() => {}} />
            ) : null}
          </DragOverlay>
        </DndContext>
      </section>
    </main>
  );
}

function KanbanColumn({ column, tasks, allTaskIds, onDelete, onEdit, onStatusChange }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const Icon = column.icon;

  return (
    <article
      className={`column ${isOver ? "is-over" : ""}`}
      style={{ "--column-accent": column.accent }}
      ref={setNodeRef}
    >
      <header className="column-header">
        <div className="column-title">
          <Icon size={19} />
          <h2>{column.title}</h2>
        </div>
        <span>{tasks.length}</span>
      </header>

      <SortableContext items={allTaskIds} strategy={verticalListSortingStrategy}>
        <div className="task-list">
          {tasks.map((task) => (
            <SortableTaskCard
              key={task.id}
              task={task}
              onDelete={onDelete}
              onEdit={onEdit}
              currentColumnId={column.id}
              onStatusChange={onStatusChange}
            />
          ))}
          {tasks.length === 0 && <p className="empty-state">Drop tasks here</p>}
        </div>
      </SortableContext>
    </article>
  );
}

function SortableTaskCard({ task, onDelete, onEdit, currentColumnId, onStatusChange }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "dragging-shell" : ""}
    >
      <TaskCard
        task={task}
        dragAttributes={attributes}
        dragListeners={listeners}
        onDelete={onDelete}
        onEdit={onEdit}
        currentColumnId={currentColumnId}
        onStatusChange={onStatusChange}
      />
    </div>
  );
}

function TaskCard({
  task,
  dragAttributes = {},
  dragListeners = {},
  onDelete,
  onEdit,
  currentColumnId = "",
  onStatusChange = () => {},
  isOverlay = false,
}) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(task.text);

  React.useEffect(() => {
    setDraft(task.text);
  }, [task.text]);

  function finishEdit() {
    onEdit(task.id, draft);
    setIsEditing(false);
  }

  return (
    <article
      className={`task-card ${PRIORITIES[task.priority].className} ${
        isOverlay ? "overlay" : ""
      }`}
    >
      <div className="task-topline">
        <span className="priority-pill">{PRIORITIES[task.priority].label}</span>
        <span className="task-code">#{task.id.slice(-4).toUpperCase()}</span>
        <button
          className="icon-button"
          type="button"
          aria-label="Delete task"
          onClick={() => onDelete(task.id)}
        >
          <Trash2 size={16} />
        </button>
      </div>

      {isEditing ? (
        <input
          className="edit-input"
          value={draft}
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
          onBlur={finishEdit}
          onKeyDown={(event) => {
            if (event.key === "Enter") finishEdit();
            if (event.key === "Escape") {
              setDraft(task.text);
              setIsEditing(false);
            }
          }}
        />
      ) : (
        <button className="task-title" type="button" onClick={() => setIsEditing(true)}>
          {task.text}
        </button>
      )}

      <footer className="task-footer">
        <button className="drag-handle" type="button" {...dragAttributes} {...dragListeners}>
          <GripVertical size={16} />
          <span>Drag</span>
        </button>
        {!isOverlay && (
          <label className="status-select">
            <span>Status</span>
            <select
              aria-label="Change task status"
              value={currentColumnId}
              onChange={(event) => onStatusChange(task.id, event.target.value)}
            >
              {COLUMNS.map((column) => (
                <option key={column.id} value={column.id}>
                  {column.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="edit-button" type="button" onClick={() => setIsEditing(true)}>
          <Pencil size={15} />
          <span>Edit</span>
        </button>
      </footer>
    </article>
  );
}
