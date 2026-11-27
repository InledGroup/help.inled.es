---
title: "PulsarUI: Declarative Native UI Framework"
description: "Architecture, component catalog, wire protocol, and SDK usage for PulsarUI: the language-agnostic SwiftUI-like declarative UI runtime of Pulsar OS."
order: 8
---

# PulsarUI: Declarative Native UI Framework

**PulsarUI** is the official native, declarative UI framework of **Pulsar OS**. It brings the **SwiftUI programming model** to Linux and across programming languages: your application describes a declarative view tree, the native runtime renders it using hardware acceleration and **Liquid Glass** components, and your process owns the state.

Unlike monolithic UI toolkits that tie developers to specific languages or heavy object models, PulsarUI is **language-agnostic by design**. The runtime is a standalone native binary (`/usr/bin/pulsar-ui`) that communicates with client processes via newline-delimited JSON over standard I/O (`stdin`/`stdout`). A first-class Python SDK is provided out of the box, and bindings can be created in minutes for Rust, Go, C++, Node.js, Zig, or Bash.

---

## 1. Architectural Philosophy

```mermaid
graph LR
    subgraph Client Application
        State["Application State"] --> ViewTree["Declarative View Definition (Python / Rust / Go)"]
        ViewTree --> JSON["JSON Lines Serializer"]
    end

    JSON -->|render / appearance| Stdio["Process Stdin"]
    Stdio --> Runtime["PulsarUI Runtime (/usr/bin/pulsar-ui)"]

    subgraph Native Runtime
        Runtime --> Diff["Tree Reconciliation & Layout Engine"]
        Diff --> RHI["Hardware Renderer (Vulkan / OpenGL)"]
        RHI --> Glass["Liquid Glass & SF Typography Engine"]
    end

    Runtime -->|ready / event / quit| Stdout["Process Stdout"]
    Stdout --> EventLoop["Client Event Dispatcher (@app.on)"]
    EventLoop --> State
```

### Core Design Pillars:
1. **Unidirectional State Flow**: State drives the view (`State -> View`). Whenever an event occurs (a button click, a text input, a timer tick), the client updates its internal state and re-renders a new view tree.
2. **Language Agnostic**: Any language capable of reading and writing newline-delimited JSON over standard pipes can create native, GPU-accelerated desktop apps.
3. **Pulsar Liquid Glass Aesthetics**: Native support for frosted acrylic materials, smooth corner radii, responsive layouts, and Apple SF Symbols.
4. **Thread-Safe & Non-Blocking**: UI callbacks and async background workers are isolated. Applications remain fluid and responsive without freezing the window thread.

---

## 2. Installation & Setup

PulsarUI is included by default in all official Pulsar OS installations as a core system component.

### On Pulsar OS / Arch Linux:
```bash
sudo pacman -S pulsar-ui
```

### Python SDK Availability:
The Python SDK is packaged with the runtime and installed into standard system site-packages:
```python
import pulsarui
```

No external pip dependencies are required.

---

## 3. Quickstart Example (Python)

Below is a complete, standalone PulsarUI application creating a modern system utility with a sidebar, form controls, and live state updates:

```python
from pulsarui import (
    App,
    Button,
    Card,
    Divider,
    HStack,
    Icon,
    Label,
    NavigationSplitView,
    ProgressView,
    Sidebar,
    SidebarItem,
    Spacer,
    TextField,
    Toggle,
    VStack,
)

app = App("Pulsar Cloud Manager", width=780, height=520)

state = {
    "selected_tab": "general",
    "sync_enabled": True,
    "bandwidth_limit": "50 MB/s",
    "progress": 0.65,
}

def view():
    tab = state["selected_tab"]
    
    # 1. Sidebar navigation
    sidebar = Sidebar([
        SidebarItem("General", "general", "gear"),
        SidebarItem("Almacenamiento", "storage", "cloud"),
        SidebarItem("Seguridad", "security", "lock.shield"),
    ], selection=tab)

    # 2. Main content panels
    if tab == "general":
        content = VStack([
            Label("Configuración General", font="title1", weight="bold"),
            Label("Administra la sincronización de tu unidad en la nube", color="secondary"),
            Divider(),
            Card(
                VStack([
                    HStack([
                        Label("Sincronización Automática", font="headline"),
                        Spacer(),
                        Toggle(value=state["sync_enabled"], id="toggle_sync"),
                    ], align="center"),
                    Label("Sincronizar archivos locales con el almacenamiento remoto en segundo plano", color="secondary", font="caption"),
                ], spacing=6),
                inset=16
            ),
            Card(
                VStack([
                    Label("Límite de Ancho de Banda", font="headline"),
                    HStack([
                        TextField(value=state["bandwidth_limit"], id="input_limit", width=220),
                        Button("Aplicar", id="btn_apply", role="default"),
                    ], spacing=8),
                ], spacing=8),
                inset=16
            ),
            Spacer(),
        ], spacing=16, padding=(24, 28))
    else:
        content = VStack([
            Label("Estado del Almacenamiento", font="title1", weight="bold"),
            ProgressView(value=state["progress"], style="bar"),
            Label("65 GB utilizados de 100 GB disponibles", color="secondary", font="callout"),
            Spacer(),
        ], spacing=14, padding=(24, 28))

    return NavigationSplitView(sidebar, content, sidebar_width=210)

# Event Handlers
@app.on("toggle_sync")
def _on_toggle(val):
    state["sync_enabled"] = bool(val)
    app.render()

@app.on("select")
def _on_nav(val):
    state["selected_tab"] = val
    app.render()

@app.on("btn_apply")
def _on_apply(_val):
    print("Aplicando configuración...")

if __name__ == "__main__":
    app.run(view)
```

---

## 4. Component Catalog

PulsarUI provides a comprehensive suite of declarative components:

### Containers & Layout
| Component | Python Node | Purpose |
| :--- | :--- | :--- |
| `VStack` | `VStack([...], spacing=8, align="leading")` | Arranges child nodes vertically. |
| `HStack` | `HStack([...], spacing=8, align="center")` | Arranges child nodes horizontally. |
| `ZStack` | `ZStack([...])` | Overlays child nodes along the Z axis. |
| `Scroll` | `Scroll(VStack([...]), axes="vertical")` | Scrollable container with native elastic inertia. |
| `Card` | `Card(child, inset=14, radius=12, material="glass")` | Framed card with optional Liquid Glass backing. |
| `NavigationSplitView` | `NavigationSplitView(sidebar, detail, width=220)` | Two-pane master-detail layout with collapsible sidebar. |
| `Sidebar` | `Sidebar([SidebarItem(...)], selection="id")` | Source-list style sidebar with selection highlighting. |
| `Grid` | `Grid([...], columns=3, spacing=10)` | Multi-column grid container. |

### Controls & Inputs
| Control | Python Node | Event Emitted |
| :--- | :--- | :--- |
| `Button` | `Button("Guardar", id="save", role="prominent")` | `click` |
| `Toggle` | `Toggle(value=True, id="toggle_id")` | `change` (bool) |
| `Checkbox` | `Checkbox(label="Recordar", value=False, id="cb_id")` | `change` (bool) |
| `TextField` | `TextField(value="", placeholder="Buscar...", id="q")` | `change` / `submit` (string) |
| `Slider` | `Slider(value=50, min=0, max=100, step=1, id="vol")` | `change` (float) |
| `Picker` | `Picker(options=["A", "B"], selected="A", id="pick")` | `change` (value) |
| `ProgressView` | `ProgressView(value=0.75, style="bar")` | Display only |

### Button Roles & Styles
* `role="default"`: Standard flat macOS push button.
* `role="prominent"`: Accent-colored primary call to action.
* `role="destructive"`: Red-tinted button for irreversible actions (e.g., Delete, Disconnect).
* `role="borderless"`: Text or icon button without outline until hovered.
* `role="glass"`: Floating Liquid Glass capsule button.

---

## 5. Wire Protocol (v1)

Clients interact with `/usr/bin/pulsar-ui` via stdin/stdout JSON lines:

### Messages sent to Runtime (Stdin):
```json
{"type":"render","window":{"title":"Mi App","width":640,"height":420},"body":{"type":"vstack","padding":[20,24],"children":[{"type":"label","text":"Hola Mundo","font":"title1"},{"type":"button","id":"btn1","text":"Aceptar","role":"prominent"}]}}
```

### Messages received from Runtime (Stdout):
```json
{"type":"ready","protocol":1,"runtime":"pulsar-ui"}
{"type":"event","id":"btn1","action":"click","value":null}
{"type":"closed"}
```

---

## 6. Comparison: PulsarUI vs. GTK4 / Libadwaita

| Feature | PulsarUI | GTK4 / Libadwaita |
| :--- | :--- | :--- |
| **Programming Paradigm** | Declarative (`State -> View`) | Imperative Object Trees |
| **Language Portability** | Language-Agnostic (JSON Protocol) | C-centric (GObject Introspection) |
| **Look & Feel** | Native Liquid Glass & macOS Styling | Adwaita Linux Styling |
| **Boilerplate Code** | Minimal (single view function) | High (XML UI definitions, signal binding) |
| **Crash Isolation** | Client crash does not corrupt compositor | In-process toolkit faults can crash application |

---

## 7. Next Steps & Contributing

- Check the [Pulsar OS Repository](https://github.com/InledGroup) for example applications.
- Build your first tool using `pulsar-cloud-wizard` as an interactive reference.
