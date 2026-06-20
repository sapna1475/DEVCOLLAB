import { useRef, useEffect } from "react";
import Editor from "@monaco-editor/react";
import { useEditorStore } from "../../store/editorStore";
import { useTheme } from "../../hooks/useTheme";

// ─────────────────────────────────────────────
// CODE EDITOR
// Wraps Monaco Editor — handles real-time sync via socket events
// Local typing emits "code:change" to the server
// Remote changes from other users come in via "code:update" and get applied
// without re-triggering our own onChange (which would cause an infinite loop)
// ─────────────────────────────────────────────
const CodeEditor = ({ socketRef, roomId, canEdit }) => {
  const { content, language, setContent } = useEditorStore();
  const { theme } = useTheme();

  const editorRef = useRef(null);
  const isRemoteUpdate = useRef(false); // flag to prevent echo loop

  // Called once when Monaco mounts — store the editor instance for later use
  const handleEditorMount = (editor) => {
    editorRef.current = editor;

    // Track cursor position and emit it so others see this user's cursor
    editor.onDidChangeCursorPosition((e) => {
      socketRef.current?.emit("cursor:move", {
        roomId,
        cursor: {
          lineNumber: e.position.lineNumber,
          column: e.position.column,
        },
      });
    });
  };

  // Called on every keystroke
  const handleChange = (value) => {
    // If this change came from a remote update being applied, don't re-emit it
    // Otherwise we'd create an infinite loop: remote update → onChange → emit → ...
    if (isRemoteUpdate.current) {
      isRemoteUpdate.current = false;
      return;
    }

    setContent(value);

    // Only emit if the user actually has edit permission
    // (canEdit is passed down based on the user's role in this room)
    if (canEdit) {
      socketRef.current?.emit("code:change", {
        roomId,
        content: value,
      });
    }
  };

  // Listen for remote code updates from other users in the room
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const handleRemoteUpdate = ({ content: remoteContent }) => {
      // Mark this as a remote update BEFORE setting state,
      // so handleChange knows to skip re-emitting it
      isRemoteUpdate.current = true;
      setContent(remoteContent);
    };

    const handleRestore = ({ content: restoredContent }) => {
      isRemoteUpdate.current = true;
      setContent(restoredContent);
    };

    socket.on("code:update", handleRemoteUpdate);
    socket.on("code:restored", handleRestore);

    return () => {
      socket.off("code:update", handleRemoteUpdate);
      socket.off("code:restored", handleRestore);
    };
  }, [socketRef.current]);

  return (
    <Editor
      height="100%"
      language={language}
      value={content}
      onChange={handleChange}
      onMount={handleEditorMount}
      theme={theme === "dark" ? "vs-dark" : "light"}
      options={{
        fontSize: 13,
        fontFamily: "'JetBrains Mono', monospace",
        minimap: { enabled: false }, // minimap adds visual noise, skip it
        scrollBeyondLastLine: false,
        readOnly: !canEdit, // viewers can look but not type
        padding: { top: 12 },
        lineNumbersMinChars: 3,
        renderLineHighlight: "none", // quieter, less "designed" look
      }}
    />
  );
};

export default CodeEditor;