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
    <div className="flex-1 flex flex-col overflow-hidden bg-[#080C12]">
      {/* Secondary Builder Header */}
      <div className="h-[52px] shrink-0 bg-[#0B1018] border-b border-[#1A2430] px-4 flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <button
            onClick={() => setActiveTab('live')}
            className="text-[#CBD5E1] hover:text-white p-1"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-[16px] font-semibold text-[#F1F5F9]">Custom Layout Builder</span>
          <span className="h-5 w-px bg-[#25303D]" />
          <div className="flex items-center gap-2">
            <input
              value={layoutName}
              onChange={(e) => setLayoutName(e.target.value)}
              className="bg-transparent text-[14px] text-[#E2E8F0] focus:outline-none focus:bg-[#111923] px-2 py-1 rounded border border-transparent focus:border-[#25303D] w-44"
            />
            <Pencil className="w-3.5 h-3.5 text-[#94A3B8]" />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setActiveCustomLayout({ name: layoutName, rows, cols, gap, snapToGrid, tiles });
              setActiveTab('live');
            }}
            className="inline-flex items-center gap-1.5 bg-[#0D131C] hover:bg-[#17212D] border border-[#25303D] text-[#E2E8F0] text-[13px] font-medium px-4 py-1.5 rounded-lg"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 bg-[#1E7CF5] hover:bg-[#3B8FF8] text-white text-[13px] font-medium px-4 py-1.5 rounded-lg"
          >
            <Save className="w-4 h-4" />
            Save Layout
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Camera Palette */}
        <aside className="w-[244px] shrink-0 bg-[#0D131C] border-r border-[#1A2430] flex flex-col">
          <div className="px-4 py-3 border-b border-[#1A2430] flex items-center justify-between">
            <span className="text-[14px] font-semibold text-[#F1F5F9]">Cameras</span>
            <span className="text-[12px] font-mono text-[#94A3B8]">{cameras.length}</span>
          </div>
          <div className="p-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cameras"
                className="w-full bg-[#080C12] border border-[#25303D] rounded-lg pl-8 pr-2.5 py-1.5 text-[12px] text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#1E7CF5]"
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
                  className="flex items-center gap-2 p-1.5 rounded-lg bg-[#111923] border border-[#1A2430] hover:border-[#2E3C4E] cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <div className="w-[52px] h-[30px] rounded overflow-hidden bg-[#05080C] shrink-0 flex items-center justify-center">
                    {cam.is_demo ? (
                      <DemoSceneCanvas scene={cam.scene} cameraName={cam.camera_name} seed={Math.abs(cam.id)} compact />
                    ) : (
                      <Video className="w-3.5 h-3.5 text-[#64748B]" />
                    )}
                  </div>
                  <span className="flex-1 text-[12px] text-[#E2E8F0] truncate">{cam.camera_name}</span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      st === 'online' ? 'bg-[#22C58B]' : 'bg-[#EF5350]'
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
          <div className="h-[52px] shrink-0 px-4 border-b border-[#1A2430] flex items-center justify-between gap-3 bg-[#090E15]">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-[13px] text-[#CBD5E1]">
                <span>Rows</span>
                <div className="flex items-center bg-[#0D131C] border border-[#25303D] rounded-lg">
                  <button
                    onClick={() => rebuildGrid(Math.max(1, rows - 1), cols)}
                    className="p-1.5 hover:bg-[#17212D]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center font-mono text-[#F1F5F9]">{rows}</span>
                  <button
                    onClick={() => rebuildGrid(Math.min(6, rows + 1), cols)}
                    className="p-1.5 hover:bg-[#17212D]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[13px] text-[#CBD5E1]">
                <span>Columns</span>
                <div className="flex items-center bg-[#0D131C] border border-[#25303D] rounded-lg">
                  <button
                    onClick={() => rebuildGrid(rows, Math.max(1, cols - 1))}
                    className="p-1.5 hover:bg-[#17212D]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center font-mono text-[#F1F5F9]">{cols}</span>
                  <button
                    onClick={() => rebuildGrid(rows, Math.min(8, cols + 1))}
                    className="p-1.5 hover:bg-[#17212D]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="h-5 w-px bg-[#25303D]" />

              <button className="text-xs" onClick={()=>{
                const t=tiles.find(x=>x.id===selectedTileId);if(!t)return;
                const right=t.col+t.colSpan<cols;
                resize(t,t.row+t.rowSpan-(right?1:0),t.col+t.colSpan-(right?0:1))
              }}>Merge</button>
              <button
                onClick={splitSelected}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D131C] hover:bg-[#17212D] border border-[#25303D] text-[12px] text-[#E2E8F0]"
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
                className="p-1.5 rounded-lg bg-[#0D131C] border border-[#25303D] text-[#CBD5E1] disabled:opacity-40"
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
                className="p-1.5 rounded-lg bg-[#0D131C] border border-[#25303D] text-[#CBD5E1] disabled:opacity-40"
                title="Redo"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={() => rebuildGrid(rows, cols)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0D131C] hover:bg-[#17212D] border border-[#25303D] text-[12px] text-[#E2E8F0]"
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
                          ? 'ring-2 ring-[#1E7CF5] bg-[#05080C]'
                          : 'border border-[#25303D] bg-[#05080C]'
                        : 'border-2 border-dashed border-[#25303D] bg-[#0D131C] hover:border-[#3B82F6]/60'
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
                          <div className="w-full h-full flex items-center justify-center bg-[#070B11]">
                            <Video className="w-8 h-8 text-[#334155]" />
                          </div>
                        )}
                        <div className="cv-overlay-top absolute inset-x-0 top-0 h-10 pointer-events-none" />
                        <div className="absolute top-2.5 left-3 flex items-center gap-2 text-[13px] font-medium text-white drop-shadow">
                          <span className="w-2 h-2 rounded-full bg-[#22C58B]" />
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
                                ? 'bg-[#1E7CF5] text-white'
                                : 'bg-black/60 text-white hover:bg-[#17212D]'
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
                            className="p-1.5 rounded-md bg-black/60 text-white hover:bg-[#EF5350]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Selection corner handles */}
                        {isSelected && (
                          <>
                            <span className="w-2.5 h-2.5 bg-white border border-[#1E7CF5] absolute top-0 left-0" />
                            <span className="w-2.5 h-2.5 bg-white border border-[#1E7CF5] absolute top-0 right-0" />
                            <span className="w-2.5 h-2.5 bg-white border border-[#1E7CF5] absolute bottom-0 left-0" />
                            <button title="Drag to resize" draggable={false} className="w-4 h-4 bg-white border border-blue-500 absolute bottom-0 right-0 cursor-se-resize"
                              onPointerDown={e=>{e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId)}}
                              onPointerUp={e=>{
                                const box=e.currentTarget.closest('.grid')!.getBoundingClientRect();
                                resize(t,Math.floor((e.clientY-box.top)*rows/box.height),Math.floor((e.clientX-box.left)*cols/box.width))
                              }}/>
                          </>
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#94A3B8]">
                        <div className="w-8 h-8 rounded-md border border-[#334155] flex items-center justify-center mb-2">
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
          <div className="h-[46px] shrink-0 px-5 border-t border-[#1A2430] bg-[#0B1018] flex items-center justify-between text-[13px]">
            <span className="text-[#CBD5E1]">{assignedCount} cameras assigned</span>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={snapToGrid}
                  onChange={(e) => setSnapToGrid(e.target.checked)}
                  className="accent-[#1E7CF5] w-4 h-4"
                />
                Snap to grid
              </label>
              <div className="h-4 w-px bg-[#25303D]" />
              <div className="flex items-center gap-2">
                <span className="text-[#94A3B8]">Gap</span>
                <div className="relative">
                  <select
                    value={gap}
                    onChange={(e) => setGap(Number(e.target.value))}
                    className="appearance-none bg-[#0D131C] border border-[#25303D] rounded-md pl-2.5 pr-7 py-1 text-[12px] text-[#F1F5F9]"
                  >
                    <option value={0}>0 px</option>
                    <option value={2}>2 px</option>
                    <option value={4}>4 px</option>
                    <option value={6}>6 px</option>
                    <option value={8}>8 px</option>
                  </select>
                  <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-[#94A3B8] absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
