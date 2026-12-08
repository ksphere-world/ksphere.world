// frontend/src/components/KindnessGraph.jsx
import { useRef, useEffect, useState, useMemo } from 'react';
import ForceGraph2D from 'react-force-graph-2d';

const drawShape = (ctx, x, y, r, shape) => {
  ctx.beginPath();
  if (shape === 'square') {
    ctx.roundRect(x - r, y - r, r * 2, r * 2, 4);
  } else if (shape === 'star') {
    const points = 5;
    const outerR = r * 1.35;
    const innerR = r * 0.6;
    const rot = (Math.PI / 2) * 3;
    ctx.moveTo(x, y - outerR);
    for (let i = 0; i < points; i++) {
      ctx.lineTo(
        x + Math.cos(rot + (i * Math.PI * 2) / points) * outerR,
        y + Math.sin(rot + (i * Math.PI * 2) / points) * outerR
      );
      ctx.lineTo(
        x + Math.cos(rot + (i * Math.PI * 2) / points + Math.PI / points) * innerR,
        y + Math.sin(rot + (i * Math.PI * 2) / points + Math.PI / points) * innerR
      );
    }
    ctx.closePath();
  } else if (shape === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      const hx = x + r * 1.1 * Math.cos(angle);
      const hy = y + r * 1.1 * Math.sin(angle);
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, 2 * Math.PI, false);
  }
};

const distToSegment = (p, a, b) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

export default function KindnessGraph({
  data,
  onNodeClick,
  onLinkClick,
  onBackgroundClick,
  focusTarget = null,
  activeTopic = 'all',
  highlightedNodeId = null
}) {
  const containerRef = useRef(null);
  const fgRef = useRef();
  const hasFittedOnce = useRef(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [processedData, setProcessedData] = useState(null);
  const [hoverNode, setHoverNode] = useState(null);
  const [hoverLink, setHoverLink] = useState(null);

  // Only keep 60fps canvas redraw running continuously when animated cosmetics exist
  const hasAnimatedCosmetics = useMemo(() => {
    if (!processedData) return false;
    const nodeAnim = processedData.nodes.some((n) =>
      ['fire', 'orbit', 'cloud'].includes(n.cosmetics?.effect) || n.cosmetics?.frame === 'cyber'
    );
    const linkAnim = processedData.links.some((l) => ['dna', 'electric'].includes(l.arrowStyle));
    return nodeAnim || linkAnim;
  }, [processedData]);

  // Recenter / Zoom-to-Fit event from HUD Refresh button
  useEffect(() => {
    const handleRecenter = () => {
      if (fgRef.current) {
        fgRef.current.d3ReheatSimulation();
        fgRef.current.zoomToFit(600, 60);
      }
    };
    window.addEventListener('recenter-graph', handleRecenter);
    return () => window.removeEventListener('recenter-graph', handleRecenter);
  }, []);

  // Smooth Camera Fly-To when user selects a node or feed story
  useEffect(() => {
    if (!focusTarget || !processedData || !fgRef.current) return;
    if (focusTarget.type === 'node') {
      const targetNode = processedData.nodes.find((n) => n.id === focusTarget.id);
      if (targetNode && typeof targetNode.x === 'number' && typeof targetNode.y === 'number') {
        fgRef.current.centerAt(targetNode.x, targetNode.y, 650);
        fgRef.current.zoom(2.4, 650);
      }
    } else if (focusTarget.type === 'link') {
      const targetLink = processedData.links.find((l) => {
        const s = typeof l.source === 'object' ? l.source.id : l.source;
        const t = typeof l.target === 'object' ? l.target.id : l.target;
        return s === focusTarget.source && t === focusTarget.target;
      });
      if (
        targetLink &&
        typeof targetLink.source === 'object' &&
        typeof targetLink.target === 'object' &&
        typeof targetLink.source.x === 'number'
      ) {
        const mx = (targetLink.source.x + targetLink.target.x) / 2;
        const my = (targetLink.source.y + targetLink.target.y) / 2;
        fgRef.current.centerAt(mx, my, 650);
        fgRef.current.zoom(2.2, 650);
      }
    }
  }, [focusTarget, processedData]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateDimensions = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) {
        setDimensions((prev) => {
          if (prev.width === w && prev.height === h) return prev;
          return { width: w, height: h };
        });
      }
    };

    updateDimensions();

    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateDimensions);
      ro.observe(el);
    }
    window.addEventListener('resize', updateDimensions);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateDimensions);
    };
  }, []);

  // Pure Geometry Coordinate-Tracking Hit Test + Smooth Drag (handles desktop & mobile cleanly)
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !processedData || !fgRef.current) return;

    let isDragging = false;
    let dragNode = null;
    let pointerDownPos = null;
    let hasDragged = false;

    const getGraphPos = (clientX, clientY) => {
      const rect = container.getBoundingClientRect();
      return fgRef.current.screen2GraphCoords(clientX - rect.left, clientY - rect.top);
    };

    const hitTest = (clientX, clientY) => {
      const graphPos = getGraphPos(clientX, clientY);
      if (!graphPos) return { bestNode: null, bestLink: null };
      const zoomScale = fgRef.current.zoom() || 1;

      let bestNode = null;
      let bestNodeDist = Infinity;
      processedData.nodes.forEach((n) => {
        if (typeof n.x !== 'number') return;
        const baseRadius = n.ghost ? 6 : 14 + Math.min((n.impactCount || 0) * 2.5, 22);
        const r = baseRadius + 18 / zoomScale;
        const d = Math.hypot(n.x - graphPos.x, n.y - graphPos.y);
        if (d <= r && d < bestNodeDist) {
          bestNode = n;
          bestNodeDist = d;
        }
      });
      if (bestNode) return { bestNode, bestLink: null };

      const threshold = 14 / zoomScale;
      let bestLink = null;
      let bestLinkDist = Infinity;

      processedData.links.forEach((l) => {
        if (typeof l.source !== 'object' || typeof l.target !== 'object') return;
        const dx = l.target.x - l.source.x;
        const dy = l.target.y - l.source.y;
        const distance = Math.hypot(dx, dy) || 1;

        let d = distToSegment(graphPos, l.source, l.target);

        if (l.curvature) {
          let minCurveDist = Infinity;
          const cx = l.source.x + dx / 2 - dy * l.curvature;
          const cy = l.source.y + dy / 2 + dx * l.curvature;
          for (let t = 0.1; t <= 0.9; t += 0.1) {
            const px = (1 - t) * (1 - t) * l.source.x + 2 * (1 - t) * t * cx + t * t * l.target.x;
            const py = (1 - t) * (1 - t) * l.source.y + 2 * (1 - t) * t * cy + t * t * l.target.y;
            const dPoint = Math.hypot(graphPos.x - px, graphPos.y - py);
            if (dPoint < minCurveDist) minCurveDist = dPoint;
          }
          d = minCurveDist;
        }

        let midX = l.source.x + dx / 2;
        let midY = l.source.y + dy / 2;
        if (l.curvature) {
          const curveApex = distance * l.curvature;
          midX += (-dy / distance) * curveApex;
          midY += (dx / distance) * curveApex;
        }
        const dMid = Math.hypot(graphPos.x - midX, graphPos.y - midY);

        const hasReactions = l.reactions && Object.keys(l.reactions).length > 0;
        const labelHitBox = l.helpsCount > 1 || hasReactions ? 28 / zoomScale : threshold;

        if ((d <= threshold || dMid <= labelHitBox) && Math.min(d, dMid) < bestLinkDist) {
          bestLink = l;
          bestLinkDist = Math.min(d, dMid);
        }
      });

      return { bestNode: null, bestLink };
    };

    const handlePointerDown = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      pointerDownPos = { x: clientX, y: clientY };
      hasDragged = false;

      const { bestNode, bestLink } = hitTest(clientX, clientY);
      if (bestNode || bestLink) {
        e.stopPropagation();
      }
      if (bestNode) {
        isDragging = true;
        dragNode = bestNode;
        fgRef.current.d3ReheatSimulation();
      }
    };

    const handlePointerMove = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      if (isDragging && dragNode) {
        e.stopPropagation();
        if (e.cancelable) e.preventDefault();
        hasDragged = true;

        const graphPos = getGraphPos(clientX, clientY);
        if (graphPos) {
          dragNode.fx = graphPos.x;
          dragNode.fy = graphPos.y;
          fgRef.current.d3ReheatSimulation();
        }
      } else if (!e.touches) {
        const { bestNode, bestLink } = hitTest(clientX, clientY);
        setHoverNode((prev) => (prev !== bestNode ? bestNode : prev));
        setHoverLink((prev) => (prev !== bestLink ? bestLink : prev));
        container.style.cursor = bestNode || bestLink ? 'pointer' : 'grab';
      }
    };

    const handlePointerUp = (e) => {
      const clientX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
      const clientY = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;

      if (isDragging && dragNode) {
        e.stopPropagation();
        dragNode.fx = undefined;
        dragNode.fy = undefined;
        isDragging = false;
        dragNode = null;
        fgRef.current.d3ReheatSimulation();
      }

      if (pointerDownPos) {
        const dist = Math.hypot(clientX - pointerDownPos.x, clientY - pointerDownPos.y);
        if (dist < 10 && !hasDragged) {
          e.stopPropagation();
          const { bestNode, bestLink } = hitTest(clientX, clientY);
          if (bestNode && onNodeClick) onNodeClick(bestNode, { clientX, clientY });
          else if (bestLink && onLinkClick) onLinkClick(bestLink, { clientX, clientY });
          else if (onBackgroundClick) onBackgroundClick({ clientX, clientY });
        }
      }
      pointerDownPos = null;
      hasDragged = false;
    };

    const opts = { capture: true, passive: false };
    container.addEventListener('mousedown', handlePointerDown, opts);
    container.addEventListener('mousemove', handlePointerMove, opts);
    container.addEventListener('mouseup', handlePointerUp, opts);
    container.addEventListener('touchstart', handlePointerDown, opts);
    container.addEventListener('touchmove', handlePointerMove, opts);
    container.addEventListener('touchend', handlePointerUp, opts);

    return () => {
      container.removeEventListener('mousedown', handlePointerDown, opts);
      container.removeEventListener('mousemove', handlePointerMove, opts);
      container.removeEventListener('mouseup', handlePointerUp, opts);
      container.removeEventListener('touchstart', handlePointerDown, opts);
      container.removeEventListener('touchmove', handlePointerMove, opts);
      container.removeEventListener('touchend', handlePointerUp, opts);
    };
  }, [processedData, dimensions.width, dimensions.height, onNodeClick, onLinkClick, onBackgroundClick]);

  // Merge updated data into existing D3 physics pointers without scattering positions
  useEffect(() => {
    if (!data) return;

    const timer = setTimeout(() => {
      setProcessedData((prev) => {
        const helpCount = {};
        data.nodes.forEach((n) => {
          helpCount[n.id] = 0;
        });

        const linkPairs = new Set();
        data.links.forEach((l) => {
          const s = typeof l.source === 'object' ? l.source.id : l.source;
          const t = typeof l.target === 'object' ? l.target.id : l.target;
          linkPairs.add(`${s}|${t}`);
          if (helpCount[s] !== undefined) helpCount[s] += l.helpsCount || 1;
        });

        const oldNodeMap = new Map();
        const oldLinkMap = new Map();
        if (prev?.nodes) prev.nodes.forEach((n) => oldNodeMap.set(n.id, n));
        if (prev?.links) {
          prev.links.forEach((l) => {
            const sId = typeof l.source === 'object' ? l.source.id : l.source;
            const tId = typeof l.target === 'object' ? l.target.id : l.target;
            oldLinkMap.set(`${sId}|${tId}`, l);
          });
        }

        const nodes = data.nodes.map((n) => {
          const oldNode = oldNodeMap.get(n.id);
          if (oldNode) {
            if (oldNode.value !== n.value) oldNode.imgCache = null; // Reset cached avatar if changed
            Object.assign(oldNode, n, {
              x: oldNode.x,
              y: oldNode.y,
              vx: oldNode.vx,
              vy: oldNode.vy,
              fx: oldNode.fx,
              fy: oldNode.fy,
              impactCount: helpCount[n.id] || 0
            });
            return oldNode;
          }
          return { ...n, impactCount: helpCount[n.id] || 0 };
        });

        const links = data.links.map((l) => {
          const sId = typeof l.source === 'object' ? l.source.id : l.source;
          const tId = typeof l.target === 'object' ? l.target.id : l.target;
          const oldLink = oldLinkMap.get(`${sId}|${tId}`);
          const hasReverse = linkPairs.has(`${tId}|${sId}`);

          if (oldLink) {
            oldLink.reactions = l.reactions;
            oldLink.comment = l.comment;
            oldLink.topic = l.topic;
            oldLink.commentCount = l.commentCount;
            oldLink.helpsCount = l.helpsCount || 1;
            oldLink.isQuestMode = l.isQuestMode;
            oldLink.curvature = hasReverse ? 0.25 : 0;
            oldLink.arrowStyle = l.arrowStyle;
            return oldLink;
          }

          return { ...l, curvature: hasReverse ? 0.25 : 0 };
        });

        return { nodes, links };
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [data]);

  useEffect(() => {
    if (fgRef.current && dimensions.width > 0 && dimensions.height > 0) {
      fgRef.current.d3Force('charge').strength(-750).distanceMax(500);
      fgRef.current.d3Force('link').distance(125);
    }
  }, [processedData, dimensions.width, dimensions.height]);

  // Topic & focus matching helpers
  const activeNodeFocus = hoverNode?.id || highlightedNodeId;
  const topicActiveNodes = useMemo(() => {
    if (!processedData || activeTopic === 'all') return null;
    const set = new Set();
    processedData.links.forEach((l) => {
      if ((l.topic || 'general') === activeTopic || (activeTopic === 'daily-quest' && l.isQuestMode)) {
        set.add(typeof l.source === 'object' ? l.source.id : l.source);
        set.add(typeof l.target === 'object' ? l.target.id : l.target);
      }
    });
    return set;
  }, [processedData, activeTopic]);

  const isLinkMatchingTopic = (link) => {
    if (activeTopic === 'all') return true;
    if (activeTopic === 'daily-quest') return !!link.isQuestMode;
    return (link.topic || 'general') === activeTopic;
  };

  return (
    <div ref={containerRef} className="w-full h-full rounded-3xl flex items-center justify-center bg-transparent relative">
      {processedData && dimensions.width > 0 && dimensions.height > 0 ? (
        <ForceGraph2D
          ref={fgRef}
          width={dimensions.width}
          height={dimensions.height}
          graphData={processedData}
          backgroundColor="transparent"
          autoPauseRedraw={!hasAnimatedCosmetics && !hoverNode && !hoverLink}
          onEngineStop={() => {
            if (!hasFittedOnce.current && fgRef.current && processedData.nodes.length > 1) {
              hasFittedOnce.current = true;
              fgRef.current.zoomToFit(500, 70);
            }
          }}
          linkColor={(link) => {
            const s = typeof link.source === 'object' ? link.source.id : link.source;
            const t = typeof link.target === 'object' ? link.target.id : link.target;
            const dimByTopic = activeTopic !== 'all' && !isLinkMatchingTopic(link);
            const dimByHover = activeNodeFocus && s !== activeNodeFocus && t !== activeNodeFocus;

            if (link === hoverLink) return '#f472b6';
            if (dimByTopic || dimByHover) return 'rgba(148, 163, 184, 0.25)';

            const style = link.arrowStyle || 'classic';
            if (['rainbow', 'dna', 'footprints'].includes(style)) return 'rgba(0,0,0,0)';

            let baseColor = (link.customColor || '#000000').trim().toLowerCase();
            if (['#cbd5e1', '#ffffff', '', '#94a3b8'].includes(baseColor)) {
              baseColor = '#0f172a';
            }
            return style === 'electric' ? '#60a5fa' : baseColor;
          }}
          linkWidth={(link) => {
            if (link === hoverLink) return 6;
            const style = link.arrowStyle || 'classic';
            if (['rainbow', 'dna', 'footprints'].includes(style)) return 0;
            const s = typeof link.source === 'object' ? link.source.id : link.source;
            const t = typeof link.target === 'object' ? link.target.id : link.target;
            if (activeNodeFocus && (s === activeNodeFocus || t === activeNodeFocus)) return 4.5;
            return style === 'electric' ? 4.5 : 3;
          }}
          linkDirectionalArrowLength={(link) => (link === hoverLink ? 15 : 11)}
          linkDirectionalArrowRelPos={0.78}
          linkDirectionalArrowColor={(link) => {
            const s = typeof link.source === 'object' ? link.source.id : link.source;
            const t = typeof link.target === 'object' ? link.target.id : link.target;
            const dimByTopic = activeTopic !== 'all' && !isLinkMatchingTopic(link);
            const dimByHover = activeNodeFocus && s !== activeNodeFocus && t !== activeNodeFocus;
            if (dimByTopic || dimByHover) return 'rgba(148, 163, 184, 0.35)';
            if (link === hoverLink) return '#f472b6';
            if (link.arrowStyle === 'electric') return '#2563eb';
            let baseColor = (link.customColor || '#000000').trim().toLowerCase();
            if (['#cbd5e1', '#ffffff', '', '#94a3b8'].includes(baseColor)) baseColor = '#0f172a';
            return baseColor;
          }}
          linkCurvature={(link) => link.curvature || 0}
          linkLineDash={(link) => (link.arrowStyle === 'dashed' ? [6, 6] : [])}
          linkDirectionalParticles={(link) => (link.arrowStyle === 'electric' ? 2 : 0)}
          linkDirectionalParticleWidth={3.5}
          linkDirectionalParticleColor={() => '#ffffff'}
          linkDirectionalParticleSpeed={0.015}
          linkCanvasObjectMode={() => 'after'}
          linkCanvasObject={(link, ctx) => {
            const isHovered = link === hoverLink;
            const start = link.source;
            const end = link.target;
            if (typeof start !== 'object' || typeof end !== 'object') return;

            const dimByTopic = activeTopic !== 'all' && !isLinkMatchingTopic(link);
            const dimByHover = activeNodeFocus && start.id !== activeNodeFocus && end.id !== activeNodeFocus;
            if (dimByTopic || dimByHover) return;

            const totalReacts = link.reactions
              ? Object.values(link.reactions).reduce((a, b) => a + b, 0)
              : 0;
            const hasLabel = link.helpsCount > 1;
            const hasComments = (link.commentCount || 0) > 0;
            const arrStyle = link.arrowStyle;

            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const distance = Math.hypot(dx, dy) || 1;

            if (['rainbow', 'dna', 'footprints'].includes(arrStyle)) {
              ctx.save();
              if (isHovered) {
                ctx.shadowColor = '#f472b6';
                ctx.shadowBlur = 20;
              }
              if (arrStyle === 'rainbow') {
                const grad = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
                grad.addColorStop(0, '#ef4444');
                grad.addColorStop(0.2, '#f97316');
                grad.addColorStop(0.4, '#eab308');
                grad.addColorStop(0.6, '#22c55e');
                grad.addColorStop(0.8, '#3b82f6');
                grad.addColorStop(1, '#a855f7');
                ctx.strokeStyle = grad;
                ctx.lineWidth = isHovered ? 10 : 5.5;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(start.x, start.y);
                if (link.curvature) {
                  const cx = start.x + dx / 2 - dy * link.curvature;
                  const cy = start.y + dy / 2 + dx * link.curvature;
                  ctx.quadraticCurveTo(cx, cy, end.x, end.y);
                } else {
                  ctx.lineTo(end.x, end.y);
                }
                ctx.stroke();
              } else if (arrStyle === 'dna') {
                ctx.lineWidth = isHovered ? 4 : 2.2;
                const timeSpeed = Date.now() / 400;
                const drawStrand = (useCos, color) => {
                  ctx.beginPath();
                  for (let i = 0; i <= distance; i += 8) {
                    const t = i / distance;
                    const px = start.x + dx * t;
                    const py = start.y + dy * t;
                    const wave = (useCos ? Math.cos : Math.sin)(t * Math.PI * 4 + timeSpeed) * (isHovered ? 11 : 7);
                    const perpX = (-dy / distance) * wave;
                    const perpY = (dx / distance) * wave;
                    let cx = px;
                    let cy = py;
                    if (link.curvature) {
                      cx += -dy * link.curvature * Math.sin(t * Math.PI);
                      cy += dx * link.curvature * Math.sin(t * Math.PI);
                    }
                    if (i === 0) ctx.moveTo(cx + perpX, cy + perpY);
                    else ctx.lineTo(cx + perpX, cy + perpY);
                  }
                  ctx.strokeStyle = color;
                  ctx.stroke();
                };
                drawStrand(false, '#22c55e');
                drawStrand(true, '#3b82f6');
              } else if (arrStyle === 'footprints') {
                const steps = Math.floor(distance / 22);
                ctx.font = isHovered ? '15px Arial' : '10px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                for (let i = 1; i < steps; i++) {
                  const t = i / steps;
                  let px = start.x + dx * t;
                  let py = start.y + dy * t;
                  if (link.curvature) {
                    px += -dy * link.curvature * Math.sin(t * Math.PI);
                    py += dx * link.curvature * Math.sin(t * Math.PI);
                  }
                  const offset = i % 2 === 0 ? (isHovered ? 9 : 5) : isHovered ? -9 : -5;
                  ctx.save();
                  ctx.translate(px + (-dy / distance) * offset, py + (dx / distance) * offset);
                  ctx.rotate(Math.atan2(dy, dx) + Math.PI / 2);
                  ctx.fillText('🐾', 0, 0);
                  ctx.restore();
                }
              }
              ctx.restore();
            }

            if (!hasLabel && totalReacts === 0 && !hasComments) return;

            let midX = start.x + dx / 2;
            let midY = start.y + dy / 2;
            if (link.curvature) {
              const curveApex = distance * link.curvature;
              midX += (-dy / distance) * curveApex;
              midY += (dx / distance) * curveApex;
            }

            let drawReactionX = midX;
            let drawReactionY = midY;

            if (hasLabel) {
              const label = `${link.helpsCount}x`;
              const fontSize = 10;
              ctx.font = `900 ${isHovered ? fontSize + 2 : fontSize}px "Inter", sans-serif`;
              const textWidth = ctx.measureText(label).width;
              const bgWidth = textWidth + 8;
              const bgHeight = fontSize + 6;

              ctx.fillStyle = isHovered ? '#f472b6' : '#facc15';
              ctx.beginPath();
              ctx.roundRect(midX - bgWidth / 2, midY - bgHeight / 2, bgWidth, bgHeight, 6);
              ctx.fill();
              ctx.lineWidth = isHovered ? 2 : 1.5;
              ctx.strokeStyle = '#000000';
              ctx.stroke();

              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = isHovered ? '#ffffff' : '#000000';
              ctx.fillText(label, midX, midY + 0.5);

              drawReactionX = midX + bgWidth / 2 + 8;
              drawReactionY = midY - bgHeight / 2 - 4;
            }

            if (totalReacts > 0) {
              const topEmoji = Object.entries(link.reactions).sort((a, b) => b[1] - a[1])[0][0];
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.roundRect(drawReactionX - 11, drawReactionY - 10, 22, 20, 6);
              ctx.fill();
              ctx.lineWidth = 1.2;
              ctx.strokeStyle = '#000000';
              ctx.stroke();
              ctx.font = '12px Arial';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(topEmoji, drawReactionX, drawReactionY + 1);
            } else if (hasComments) {
              ctx.fillStyle = '#e0f2fe';
              ctx.beginPath();
              ctx.roundRect(drawReactionX - 10, drawReactionY - 9, 20, 18, 5);
              ctx.fill();
              ctx.lineWidth = 1.2;
              ctx.strokeStyle = '#000000';
              ctx.stroke();
              ctx.font = '10px Arial';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('💬', drawReactionX, drawReactionY + 1);
            }
          }}
          d3VelocityDecay={0.75}
          warmupTicks={80}
          cooldownTicks={60}
          enableZoom={true}
          enableNodeDrag={false}
          nodeCanvasObject={(node, ctx) => {
            const isGhost = node.ghost;
            const isHovered = node === hoverNode;
            const isFocusHighlighted = focusTarget?.type === 'node' && focusTarget.id === node.id;
            const nodeRadius = isGhost ? 6 : 14 + Math.min((node.impactCount || 0) * 2.5, 22);
            const shape = node.shape || 'circle';
            const type = node.type || 'color';
            const value = node.value || '#10b981';
            const eff = node.cosmetics?.effect || 'none';

            ctx.save();

            // Dim non-matching nodes when filtering by topic
            if (topicActiveNodes && !topicActiveNodes.has(node.id)) {
              ctx.globalAlpha = 0.25;
            } else if (activeNodeFocus && activeNodeFocus !== node.id && !isHovered) {
              ctx.globalAlpha = 0.72;
            }

            // Focus pulse ring when flown to from Feed / Search / Leaderboard
            if (isFocusHighlighted && !isGhost) {
              ctx.beginPath();
              drawShape(ctx, node.x, node.y, nodeRadius + 10, shape);
              ctx.strokeStyle = '#ec4899';
              ctx.lineWidth = 3.5;
              ctx.setLineDash([5, 4]);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            if (!isGhost && eff !== 'none' && !isHovered) {
              ctx.beginPath();
              if (eff === 'fire') {
                const randoFlare = (Date.now() % 500) / 100;
                drawShape(ctx, node.x, node.y, nodeRadius + 4 + randoFlare, shape);
                ctx.fillStyle = 'rgba(239, 68, 68, 0.75)';
                ctx.shadowColor = '#f97316';
                ctx.shadowBlur = 28;
              } else if (eff === 'neon') {
                drawShape(ctx, node.x, node.y, nodeRadius + 3, shape);
                ctx.fillStyle = 'rgba(217, 70, 239, 0.45)';
                ctx.shadowColor = '#ec4899';
                ctx.shadowBlur = 16;
              } else if (eff === 'holy') {
                drawShape(ctx, node.x, node.y, nodeRadius + 5, shape);
                ctx.fillStyle = 'rgba(252, 211, 77, 0.35)';
                ctx.shadowColor = '#fcd34d';
                ctx.shadowBlur = 18;
              } else if (eff === 'orbit') {
                const time = Date.now() / 600;
                const pX = node.x + (nodeRadius + 8) * Math.cos(time);
                const pY = node.y + (nodeRadius + 8) * Math.sin(time);
                const pX2 = node.x + (nodeRadius + 8) * Math.cos(time + Math.PI);
                const pY2 = node.y + (nodeRadius + 8) * Math.sin(time + Math.PI);
                ctx.arc(pX, pY, 3, 0, 2 * Math.PI);
                ctx.arc(pX2, pY2, 3, 0, 2 * Math.PI);
                ctx.fillStyle = '#38bdf8';
                ctx.shadowColor = '#0ea5e9';
                ctx.shadowBlur = 10;
              } else if (eff === 'cloud') {
                const bounce = Math.abs(Math.sin(Date.now() / 300)) * 2;
                drawShape(ctx, node.x, node.y - bounce, nodeRadius + 4, shape);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                ctx.shadowColor = '#94a3b8';
                ctx.shadowBlur = 14;
              }
              ctx.fill();
              ctx.shadowBlur = 0;
              ctx.shadowOffsetX = 0;
              ctx.shadowOffsetY = 0;
            }

            if (node.glowingQuestHalo && !isGhost && !isHovered) {
              ctx.beginPath();
              drawShape(ctx, node.x, node.y, nodeRadius + 6, shape);
              ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
              ctx.shadowColor = '#fbbf24';
              ctx.shadowBlur = 20;
              ctx.fill();
            }

            if (isHovered && !isGhost) {
              ctx.translate(node.x, node.y);
              ctx.scale(1.2, 1.2);
              ctx.translate(-node.x, -node.y);
              ctx.shadowColor = '#f472b6';
              ctx.shadowBlur = 18;
              ctx.shadowOffsetX = 0;
              ctx.shadowOffsetY = 0;
            } else if (!isGhost && eff === 'none' && !node.glowingQuestHalo) {
              ctx.shadowColor = '#000000';
              ctx.shadowBlur = 0;
              ctx.shadowOffsetX = 3;
              ctx.shadowOffsetY = 3;
            } else {
              ctx.shadowColor = '#000000';
              ctx.shadowOffsetX = 2;
              ctx.shadowOffsetY = 2;
              ctx.shadowBlur = 0;
            }

            drawShape(ctx, node.x, node.y, nodeRadius, shape);

            if (isGhost) {
              ctx.fillStyle = '#e2e8f0';
              ctx.fill();
            } else if (type === 'color') {
              ctx.fillStyle = value;
              ctx.fill();
            } else if (type === 'emoji') {
              ctx.fillStyle = '#ffffff';
              ctx.fill();
            } else if (type === 'image') {
              ctx.fillStyle = '#ffffff';
              ctx.fill();
              ctx.save();
              ctx.clip();

              if (!node.imgCache && value) {
                const img = new Image();
                img.crossOrigin = 'Anonymous';
                img.onerror = () => {
                  img._failed = true;
                };
                img.src = value;
                node.imgCache = img;
              }
              if (
                node.imgCache &&
                node.imgCache.complete &&
                node.imgCache.naturalWidth > 0 &&
                !node.imgCache._failed
              ) {
                ctx.drawImage(
                  node.imgCache,
                  node.x - nodeRadius,
                  node.y - nodeRadius,
                  nodeRadius * 2,
                  nodeRadius * 2
                );
              } else {
                // Safe fallback initials if image is loading or failed
                ctx.fillStyle = '#fde047';
                ctx.fillRect(node.x - nodeRadius, node.y - nodeRadius, nodeRadius * 2, nodeRadius * 2);
                ctx.fillStyle = '#000000';
                ctx.font = `900 ${Math.max(10, nodeRadius * 0.8)}px "Inter", sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText((node.id || '?').slice(0, 2), node.x, node.y + 1);
              }
              ctx.restore();
            }

            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
            ctx.shadowColor = 'rgba(0,0,0,0)';

            const isUnclaimed = node.is_claimed === false;
            drawShape(ctx, node.x, node.y, nodeRadius, shape);
            ctx.lineWidth = isGhost ? 1 : isUnclaimed ? 2 : 1.75;

            if (isUnclaimed) {
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = '#f59e0b';
            } else {
              ctx.setLineDash([]);
              ctx.strokeStyle = isGhost ? '#94a3b8' : '#000000';
            }
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();

            const frame = node.cosmetics?.frame || 'none';
            if (!isGhost && frame !== 'none') {
              ctx.save();
              if (frame === 'vines') {
                ctx.lineWidth = 4;
                ctx.strokeStyle = '#15803d';
                drawShape(ctx, node.x, node.y, nodeRadius + 3, shape);
                ctx.stroke();
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.arc(node.x - nodeRadius, node.y - 4, 3, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(node.x + nodeRadius, node.y + 5, 4, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(node.x, node.y - nodeRadius - 2, 3, 0, Math.PI * 2);
                ctx.fill();
              } else if (frame === 'cyber') {
                const timeDash = (Date.now() / 50) % 20;
                ctx.lineWidth = 3;
                ctx.setLineDash([8, 6, 2, 6]);
                ctx.lineDashOffset = timeDash;
                ctx.strokeStyle = '#06b6d4';
                drawShape(ctx, node.x - 1, node.y - 1, nodeRadius + 3, shape);
                ctx.stroke();
                ctx.strokeStyle = '#d946ef';
                ctx.lineDashOffset = -timeDash;
                drawShape(ctx, node.x + 2, node.y + 2, nodeRadius + 3, shape);
                ctx.stroke();
              } else if (frame === 'diamond') {
                ctx.strokeStyle = '#93c5fd';
                ctx.lineWidth = 5;
                ctx.shadowColor = '#3b82f6';
                ctx.shadowBlur = 12;
                drawShape(ctx, node.x, node.y, nodeRadius + 5, 'hexagon');
                ctx.stroke();
                ctx.shadowBlur = 0;
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = '#ffffff';
                drawShape(ctx, node.x, node.y, nodeRadius + 5, 'hexagon');
                ctx.stroke();
              } else if (frame === 'donut') {
                ctx.strokeStyle = '#f472b6';
                ctx.lineWidth = 7;
                drawShape(
                  ctx,
                  node.x,
                  node.y,
                  nodeRadius + 4,
                  shape === 'hexagon' || shape === 'square' ? shape : 'circle'
                );
                ctx.stroke();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(node.x - nodeRadius, node.y - nodeRadius);
                ctx.lineTo(node.x - nodeRadius + 3, node.y - nodeRadius + 4);
                ctx.stroke();
                ctx.strokeStyle = '#fef08a';
                ctx.beginPath();
                ctx.moveTo(node.x + nodeRadius + 2, node.y);
                ctx.lineTo(node.x + nodeRadius - 1, node.y + 5);
                ctx.stroke();
              }
              ctx.restore();
            }

            if (!isGhost && type === 'emoji') {
              ctx.font = `${nodeRadius * 1.2}px Arial`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(value, node.x, node.y + 1);
            }

            if (node.glowingQuestHalo && !isGhost) {
              ctx.save();
              ctx.translate(node.x - nodeRadius * 0.6, node.y - nodeRadius * 0.9);
              ctx.rotate(-0.35);
              ctx.font = `${Math.max(15, nodeRadius * 1.25)}px Arial`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.shadowColor = 'rgba(0,0,0,0.75)';
              ctx.shadowBlur = 5;
              ctx.fillText('👑', 0, 0);
              ctx.restore();
            }

            const label = node.id;
            const fontSize = isGhost ? 10 : 11.5;
            ctx.font = `900 ${fontSize}px "Inter", sans-serif`;
            const textWidth = ctx.measureText(label).width;

            const isVerified = node.cosmetics?.verified || node.verified;
            const badgeWidthOffset = isVerified ? 16 : 0;
            const badgeWidth = textWidth + 16 + badgeWidthOffset;
            const badgeHeight = fontSize + 9;
            const badgeY = node.y + nodeRadius + 8;

            if (!isGhost) {
              ctx.fillStyle = '#000000';
              ctx.beginPath();
              ctx.roundRect(node.x - badgeWidth / 2 + 2, badgeY + 2, badgeWidth, badgeHeight, 6);
              ctx.fill();

              ctx.fillStyle = isFocusHighlighted ? '#fef08a' : '#ffffff';
              ctx.beginPath();
              ctx.roundRect(node.x - badgeWidth / 2, badgeY, badgeWidth, badgeHeight, 6);
              ctx.fill();

              ctx.lineWidth = 1.2;
              ctx.strokeStyle = '#000000';
              ctx.stroke();
            }

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isGhost ? '#94a3b8' : '#000000';

            const textDrawX = isVerified ? node.x - 7 : node.x;
            ctx.fillText(label, textDrawX, badgeY + badgeHeight / 2 + 0.5);

            if (isVerified) {
              const checkX = textDrawX + textWidth / 2 + 9;
              const checkY = badgeY + badgeHeight / 2 + 0.5;
              ctx.fillStyle = '#3b82f6';
              ctx.beginPath();
              ctx.arc(checkX, checkY, 5.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.5;
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(checkX - 2.5, checkY);
              ctx.lineTo(checkX - 0.5, checkY + 2);
              ctx.lineTo(checkX + 2.5, checkY - 2.5);
              ctx.stroke();
            }

            if (node.title) {
              const titleFont = 9;
              ctx.font = `800 ${titleFont}px "Inter", sans-serif`;
              const titleWidth = ctx.measureText(node.title).width;
              const tBadgeW = titleWidth + 10;
              const tBadgeH = titleFont + 6;
              const tBadgeY = badgeY + badgeHeight + 1;

              ctx.fillStyle = '#fef08a';
              ctx.beginPath();
              ctx.roundRect(node.x - tBadgeW / 2, tBadgeY, tBadgeW, tBadgeH, 4);
              ctx.fill();
              ctx.lineWidth = 1;
              ctx.strokeStyle = '#000000';
              ctx.stroke();
              ctx.fillStyle = '#000000';
              ctx.fillText(node.title, node.x, tBadgeY + tBadgeH / 2 + 0.5);
            }

            if (node.reactions) {
              const entries = Object.entries(node.reactions).sort((a, b) => b[1] - a[1]);
              let ringOffset = 0;
              entries.forEach(([emoji, count], idx) => {
                if (idx > 1) return;
                const popX = node.x + nodeRadius + 2;
                const popY = node.y - nodeRadius + ringOffset * 15 - 2;
                const eFont = 10;
                ctx.font = `800 ${eFont - 2}px "Inter", sans-serif`;
                const width = count > 1 ? 22 : 14;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.roundRect(popX - width / 2, popY - eFont, width + 4, eFont + 6, 6);
                ctx.fill();
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = '#000000';
                ctx.stroke();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#000';
                ctx.fillText(count > 1 ? `${emoji} ${count}` : emoji, popX + 2, popY - 2);
                ringOffset++;
              });
            }
          }}
        />
      ) : (
        <p className="text-slate-500 font-black uppercase text-xs tracking-widest">Loading network...</p>
      )}
    </div>
  );
}
