import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Pencil,
  Eye,
  Save,
  Search,
  GripVertical,
  Minus,
  Plus,
  LayoutGrid,
  Undo2,
  Redo2,
  RotateCcw,
  Pin,
  Trash2,
  ChevronDown,
  Video,
} from 'lucide-react';
import type { Camera, LayoutTileGeometry } from '../../types';
import { useAppStore } from '../../stores/useAppStore';
import { createDefaultCustomTiles, createGateOverviewTemplate } from '../../utils/layoutEngine';
import { api } from '../../services/api';
import { DemoSceneCanvas } from '../monitoring/DemoSceneCanvas';

interface Props {
  cameras: Camera[];
  onSavedView: () => void;
}

export const CustomLayoutBuilder: React.FC<Props> = ({ cameras, onSavedView }) => {
  const { setActiveTab, setActiveCustomLayout, addToast, statusOverrides } = useAppStore();

  const initial = useMemo(() => {
    const tpl = createGateOverviewTemplate();
    // Pre-assign first 8 cameras if available so it looks immediately alive
    const tiles = tpl.tiles.map((t, idx) => ({
      ...t,
      cameraId: idx < 8 && cameras[idx] ? cameras[idx].id : null,
    }));
    return { rows: tpl.rows, cols: tpl.cols, tiles };
  }, [cameras]);

  const [layoutName, setLayoutName] = useState('Gate Overview');
  const [rows, setRows] = useState(initial.rows);
  const [cols, setCols] = useState(initial.cols);
  const [tiles, setTiles] = useState<LayoutTileGeometry[]>(initial.tiles);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(initial.tiles[0]?.id || null);
  const [search, setSearch] = useState('');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [gap, setGap] = useState(6);
  const [history, setHistory] = useState<LayoutTileGeometry[][]>([]);
  const [future, setFuture] = useState<LayoutTileGeometry[][]>([]);

  const pushHistory = (nextTiles: LayoutTileGeometry[]) => {
    setHistory((h) => [...h.slice(-20), tiles]);
    setFuture([]);
    setTiles(nextTiles);
  };

  const filteredCams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cameras.filter((c) => !q || c.camera_name.toLowerCase().includes(q));
  }, [cameras, search]);

  const assignedCount = tiles.filter((t) => t.cameraId != null).length;

  const rebuildGrid = (newRows: number, newCols: number) => {
    const assigned=tiles.filter(t=>t.cameraId!=null);
    if(assigned.length>newRows*newCols){addToast({type:'error',title:'Remove a camera before shrinking this grid'});return}
    const next = createDefaultCustomTiles(newRows,newCols).map((t,i)=>({...t,cameraId:assigned[i]?.cameraId??null,pinned:assigned[i]?.pinned}));
    pushHistory(next);
    setRows(newRows);
    setCols(newCols);
    setSelectedTileId(next[0]?.id || null);
  };

  const resize=(t:LayoutTileGeometry,endRow:number,endCol:number)=>{
    const rowSpan=Math.max(1,Math.min(rows,endRow+1)-t.row);
    const colSpan=Math.max(1,Math.min(cols,endCol+1)-t.col);
    const big={...t,rowSpan,colSpan};
    const intersects=(a:LayoutTileGeometry,b:LayoutTileGeometry)=>a.row<b.row+b.rowSpan&&a.col<b.col+b.colSpan&&b.row<a.row+a.rowSpan&&b.col<a.col+a.colSpan;
    const keep=tiles.filter(x=>x.id!==t.id&&!intersects(big,x));
    const displaced=tiles.filter(x=>x.id!==t.id&&intersects(big,x)&&x.cameraId!=null);
    const free=createDefaultCustomTiles(rows,cols).filter(x=>![...keep,big].some(y=>intersects(x,y)));
    if(displaced.length>free.length){addToast({type:'error',title:'Clear a camera first to make room'});return}
    pushHistory([...keep,big,...free.map((x,i)=>({...x,cameraId:displaced[i]?.cameraId??null}))]);
  };
  const splitSelected = () => {
    if (!selectedTileId) return;
    const target = tiles.find((t) => t.id === selectedTileId);
    if (!target || (target.rowSpan === 1 && target.colSpan === 1)) return;
    const others = tiles.filter((t) => t.id !== target.id);
    const created: LayoutTileGeometry[] = [];
    for (let r = target.row; r < target.row + target.rowSpan; r++) {
      for (let c = target.col; c < target.col + target.colSpan; c++) {
        created.push({
          id: `t-${r}-${c}-${Math.random().toString(36).slice(2, 6)}`,
          row: r,
          col: c,
          rowSpan: 1,
          colSpan: 1,
          cameraId: r === target.row && c === target.col ? target.cameraId : null,
        });
      }
    }
    pushHistory([...others, ...created]);
  };

  const handleSave = async () => {
    const cfg = {
      name: layoutName.trim() || 'Custom Layout',
      rows,
      cols,
      gap,
      snapToGrid,
      tiles,
    };
    setActiveCustomLayout(cfg);
    try {
      await api.createView({
        view_name: cfg.name,
        layout_type: 'custom',
        layout_configuration: { rows, cols, gap, tiles },
        display_preferences: { snapToGrid },
        cameras: tiles
          .filter((t) => t.cameraId && t.cameraId > 0)
          .map((t, i) => ({
            camera_id: t.cameraId!,
            tile_position: i,
            tile_geometry: { row: t.row, col: t.col, rowSpan: t.rowSpan, colSpan: t.colSpan },
            is_pinned: !!t.pinned,
            stream_profile: 'auto',
            sort_order: i,
          })),
      });
      onSavedView();
    } catch {
      addToast({type:'error',title:'Layout applied locally but save failed. Check the name.'});return
    }
    addToast({ type: 'success', title: 'Layout saved', description: cfg.name });
    setActiveTab('live');
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-cv-bg">
      {/* Secondary Builder Header */}
      <div className="builder-tools h-[52px] shrink-0 bg-[#22191b] border-b border-cv-border-subtle px-4 flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <button
            onClick={() => setActiveTab('live')}
            className="text-[#e9dad4] hover:text-white p-1"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-[16px] font-semibold text-cv-text">Custom Layout Builder</span>
          <span className="h-5 w-px bg-cv-border" />
          <div className="flex items-center gap-2">
            <input
              value={layoutName}
              onChange={(e) => setLayoutName(e.target.value)}
              className="bg-transparent text-[14px] text-[#f5e9e2] focus:outline-none focus:bg-cv-surface2 px-2 py-1 rounded border border-transparent focus:border-cv-border w-44"
            />
            <Pencil className="w-3.5 h-3.5 text-cv-text-secondary" />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setActiveCustomLayout({ name: layoutName, rows, cols, gap, snapToGrid, tiles });
              setActiveTab('live');
            }}
            className="inline-flex items-center gap-1.5 bg-cv-surface hover:bg-cv-elevated border border-cv-border text-[#f5e9e2] text-[13px] font-medium px-4 py-1.5 rounded-lg"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 bg-cv-accent hover:bg-cv-accent-hover text-white text-[13px] font-medium px-4 py-1.5 rounded-lg"
          >
            <Save className="w-4 h-4" />
            Save Layout
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Camera Palette */}
        <aside className="w-[244px] shrink-0 bg-cv-surface border-r border-cv-border-subtle flex flex-col">
          <div className="px-4 py-3 border-b border-cv-border-subtle flex items-center justify-between">
            <span className="text-[14px] font-semibold text-cv-text">Cameras</span>
            <span className="text-[12px] font-mono text-cv-text-secondary">{cameras.length}</span>
          </div>
          <div className="p-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-cv-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cameras"
                className="w-full bg-cv-bg border border-cv-border rounded-lg pl-8 pr-2.5 py-1.5 text-[12px] text-cv-text placeholder-cv-muted focus:outline-none focus:border-cv-accent"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1.5">
            {filteredCams.map((cam) => {
              const st = cam.is_demo ? cam.status : statusOverrides[cam.id]?.status || cam.status;
              return (
                <div
                  key={cam.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/cv-cam', String(cam.id))}
                  className="flex items-center gap-2 p-1.5 rounded-lg bg-cv-surface2 border border-cv-border-subtle hover:border-[#7d5555] cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="w-3.5 h-3.5 text-cv-muted shrink-0" />
                  <div className="w-[52px] h-[30px] rounded overflow-hidden bg-cv-tile shrink-0 flex items-center justify-center">
                    {cam.is_demo ? (
                      <DemoSceneCanvas scene={cam.scene} cameraName={cam.camera_name} seed={Math.abs(cam.id)} compact />
                    ) : (
                      <Video className="w-3.5 h-3.5 text-cv-muted" />
                    )}
                  </div>
                  <span className="flex-1 text-[12px] text-[#f5e9e2] truncate">{cam.camera_name}</span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      st === 'online' ? 'bg-cv-online' : 'bg-cv-offline'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Canvas Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Canvas Toolbar */}
          <div className="builder-tools h-[52px] shrink-0 px-4 border-b border-cv-border-subtle flex items-center justify-between gap-3 bg-[#171316]">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-[13px] text-[#e9dad4]">
                <span>Rows</span>
                <div className="flex items-center bg-cv-surface border border-cv-border rounded-lg">
                  <button
                    onClick={() => rebuildGrid(Math.max(1, rows - 1), cols)}
                    className="p-1.5 hover:bg-cv-elevated"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center font-mono text-cv-text">{rows}</span>
                  <button
                    onClick={() => rebuildGrid(Math.min(6, rows + 1), cols)}
                    className="p-1.5 hover:bg-cv-elevated"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[13px] text-[#e9dad4]">
                <span>Columns</span>
                <div className="flex items-center bg-cv-surface border border-cv-border rounded-lg">
                  <button
                    onClick={() => rebuildGrid(rows, Math.max(1, cols - 1))}
                    className="p-1.5 hover:bg-cv-elevated"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center font-mono text-cv-text">{cols}</span>
                  <button
                    onClick={() => rebuildGrid(rows, Math.min(8, cols + 1))}
                    className="p-1.5 hover:bg-cv-elevated"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="h-5 w-px bg-cv-border" />

              <button className="text-xs" onClick={()=>{
                const t=tiles.find(x=>x.id===selectedTileId);if(!t)return;
                const right=t.col+t.colSpan<cols;
                resize(t,t.row+t.rowSpan-(right?1:0),t.col+t.colSpan-(right?0:1))
              }}>Merge</button>
              <button
                onClick={splitSelected}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cv-surface hover:bg-cv-elevated border border-cv-border text-[12px] text-[#f5e9e2]"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Split
              </button>

              <button
                disabled={history.length === 0}
                onClick={() => {
                  const prev = history[history.length - 1];
                  if (!prev) return;
                  setHistory((h) => h.slice(0, -1));
                  setFuture((f) => [tiles, ...f]);
                  setTiles(prev);
                }}
                className="p-1.5 rounded-lg bg-cv-surface border border-cv-border text-[#e9dad4] disabled:opacity-40"
                title="Undo"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                disabled={future.length === 0}
                onClick={() => {
                  const next = future[0];
                  if (!next) return;
                  setFuture((f) => f.slice(1));
                  setHistory((h) => [...h, tiles]);
                  setTiles(next);
                }}
                className="p-1.5 rounded-lg bg-cv-surface border border-cv-border text-[#e9dad4] disabled:opacity-40"
                title="Redo"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={() => rebuildGrid(rows, cols)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cv-surface hover:bg-cv-elevated border border-cv-border text-[12px] text-[#f5e9e2]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>

          {/* Interactive Grid Canvas */}
          <div className="flex-1 p-4 overflow-hidden">
            <div
              className="w-full h-full grid"
              style={{
                gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gap: `${gap}px`,
              }}
            >
              {tiles.map((t) => {
                const cam = cameras.find((c) => c.id === t.cameraId) || null;
                const isSelected = selectedTileId === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTileId(t.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const camId = Number(e.dataTransfer.getData('text/cv-cam'));
                      if (!camId) return;
                      pushHistory(
                        tiles.map((x) => (x.id === t.id ? { ...x, cameraId: camId } : x.cameraId===camId?{...x,cameraId:t.cameraId}:x))
                      );
                    }}
                    style={{
                      gridRow: `${t.row + 1} / span ${t.rowSpan}`,
                      gridColumn: `${t.col + 1} / span ${t.colSpan}`,
                    }}
                    className={`relative rounded-[8px] overflow-hidden cursor-pointer transition-colors ${
                      cam
                        ? isSelected
                          ? 'ring-2 ring-cv-accent bg-cv-tile'
                          : 'border border-cv-border bg-cv-tile'
                        : 'border-2 border-dashed border-cv-border bg-cv-surface hover:border-[#ff9485]/60'
                    }`}
                  >
                    {cam ? (
                      <>
                        {cam.is_demo ? (
                          <DemoSceneCanvas
                            scene={cam.scene}
                            cameraName={cam.camera_name}
                            seed={Math.abs(cam.id)}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#0b090a]">
                            <Video className="w-8 h-8 text-[#7d5555]" />
                          </div>
                        )}
                        <div className="cv-overlay-top absolute inset-x-0 top-0 h-10 pointer-events-none" />
                        <div className="absolute top-2.5 left-3 flex items-center gap-2 text-[13px] font-medium text-white drop-shadow">
                          <span className="w-2 h-2 rounded-full bg-cv-online" />
                          {cam.camera_name}
                        </div>
                        <div className="absolute top-2 right-2.5 flex items-center gap-1.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              pushHistory(
                                tiles.map((x) =>
                                  x.id === t.id ? { ...x, pinned: !x.pinned } : x
                                )
                              );
                            }}
                            className={`p-1.5 rounded-md ${
                              t.pinned
                                ? 'bg-cv-accent text-white'
                                : 'bg-black/60 text-white hover:bg-cv-elevated'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              pushHistory(
                                tiles.map((x) => (x.id === t.id ? { ...x, cameraId: null } : x))
                              );
                            }}
                            className="p-1.5 rounded-md bg-black/60 text-white hover:bg-cv-offline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Selection corner handles */}
                        {isSelected && (
                          <>
                            <span className="w-2.5 h-2.5 bg-white border border-cv-accent absolute top-0 left-0" />
                            <span className="w-2.5 h-2.5 bg-white border border-cv-accent absolute top-0 right-0" />
                            <span className="w-2.5 h-2.5 bg-white border border-cv-accent absolute bottom-0 left-0" />
                            <button title="Drag to resize" draggable={false} className="w-4 h-4 bg-white border border-cv-accent absolute bottom-0 right-0 cursor-se-resize"
                              onPointerDown={e=>{e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId)}}
                              onPointerUp={e=>{
                                const box=e.currentTarget.closest('.grid')!.getBoundingClientRect();
                                resize(t,Math.floor((e.clientY-box.top)*rows/box.height),Math.floor((e.clientX-box.left)*cols/box.width))
                              }}/>
                          </>
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-cv-text-secondary">
                        <div className="w-8 h-8 rounded-md border border-[#7d5555] flex items-center justify-center mb-2">
                          <Plus className="w-4 h-4" />
                        </div>
                        <span className="text-[12px]">Drop camera here</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Builder Status Bar */}
          <div className="h-[46px] shrink-0 px-5 border-t border-cv-border-subtle bg-[#22191b] flex items-center justify-between text-[13px]">
            <span className="text-[#e9dad4]">{assignedCount} cameras assigned</span>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-[#f5e9e2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={snapToGrid}
                  onChange={(e) => setSnapToGrid(e.target.checked)}
                  className="accent-cv-accent w-4 h-4"
                />
                Snap to grid
              </label>
              <div className="h-4 w-px bg-cv-border" />
              <div className="flex items-center gap-2">
                <span className="text-cv-text-secondary">Gap</span>
                <div className="relative">
                  <select
                    value={gap}
                    onChange={(e) => setGap(Number(e.target.value))}
                    className="appearance-none bg-cv-surface border border-cv-border rounded-md pl-2.5 pr-7 py-1 text-[12px] text-cv-text"
                  >
                    <option value={0}>0 px</option>
                    <option value={2}>2 px</option>
                    <option value={4}>4 px</option>
                    <option value={6}>6 px</option>
                    <option value={8}>8 px</option>
                  </select>
                  <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-cv-text-secondary absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
