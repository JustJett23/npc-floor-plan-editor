const THREE_MODULE_URL = "https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js";
const WALL_HEIGHT = 3;
const WALL_THICKNESS = 0.12;
const DOOR_HEIGHT = 2.1;
const WINDOW_SILL_HEIGHT = 0.9;
const WINDOW_HEIGHT = 1.2;
const STAIR_TOTAL_RISE = 2.7;
const STAIR_TREAD_DEPTH = 0.3;

const BLOCK_COLORS = {
  room: 0xe4eefb,
  restroom: 0xe8f4ec,
  office: 0xfff0d8,
  hallway: 0xe6f5f4,
  stairs: 0xeee8fb,
  elevator: 0xf2e8ed,
  blank: 0xf8f9fa
};

let threePromise = null;
let three = null;
let renderer = null;
let scene = null;
let camera = null;
let modelGroup = null;
let resizeObserver = null;
let cameraTarget = null;
let cameraAzimuth = Math.PI / 4;
let cameraPolar = 1;
let cameraDistance = 0;
let initialCameraDistance = 0;
let minimumCameraDistance = 2;
let maximumCameraDistance = 1000;
let pointerPosition = null;
let currentFloorLabel = "";
let materials = null;

function setStatus(message) {
  const status = document.getElementById("floor3dStatus");
  if (status) {
    status.textContent = message;
  }
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function restroomVariant(name) {
  const title = String(name || "");
  const isFemale = /\b(f|female|women|woman|girls?)\b/i.test(title);
  const isMale = /\b(m|male|men|man|boys?)\b/i.test(title);
  return isFemale && !isMale ? "female" : isMale && !isFemale ? "male" : null;
}

function sum(values) {
  return values.reduce(function(total, value) { return total + value; }, 0);
}

function sumBefore(values, index) {
  let total = 0;
  for (let current = 0; current < index; current += 1) {
    total += values[current] || 0;
  }
  return total;
}

function loadThree() {
  if (!threePromise) {
    threePromise = import(THREE_MODULE_URL).then(function(module) {
      three = module;
      return module;
    }).catch(function(error) {
      threePromise = null;
      throw error;
    });
  }
  return threePromise;
}

function createMaterials() {
  const blockMaterials = {};
  Object.keys(BLOCK_COLORS).forEach(function(type) {
    blockMaterials[type] = new three.MeshStandardMaterial({color:BLOCK_COLORS[type],roughness:.92});
  });
  blockMaterials.restroomFemale = new three.MeshStandardMaterial({color:0xf2bed1,roughness:.92});
  blockMaterials.restroomMale = new three.MeshStandardMaterial({color:0xb8d6f2,roughness:.92});

  return {
    blocks: blockMaterials,
    wall: new three.MeshStandardMaterial({color:0xc8cfd6,roughness:.9}),
    stair: new three.MeshStandardMaterial({color:0x817894,roughness:.88}),
    door: new three.MeshStandardMaterial({color:0x936b50,roughness:.8}),
    window: new three.MeshStandardMaterial({color:0x55aeca,transparent:true,opacity:.48,depthWrite:false,side:three.DoubleSide})
  };
}

function initializeViewer() {
  if (renderer) {
    return;
  }

  const host = document.getElementById("floor3dCanvas");
  scene = new three.Scene();
  scene.background = new three.Color(0xf3f5f7);
  camera = new three.PerspectiveCamera(42, 1, 0.1, 5000);
  renderer = new three.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = three.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);

  scene.add(new three.HemisphereLight(0xffffff, 0x737b85, 2));
  const sunlight = new three.DirectionalLight(0xffffff, 2.2);
  sunlight.position.set(-35, 55, 40);
  scene.add(sunlight);

  modelGroup = new three.Group();
  scene.add(modelGroup);
  materials = createMaterials();

  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(resizeRenderer);
    resizeObserver.observe(host);
  }
  window.addEventListener("resize", resizeRenderer);

  renderer.domElement.addEventListener("pointerdown",function(event) {
    if (event.button !== 0) {
      return;
    }
    pointerPosition = {x:event.clientX,y:event.clientY};
    renderer.domElement.setPointerCapture(event.pointerId);
  });
  renderer.domElement.addEventListener("pointermove",function(event) {
    if (!pointerPosition) {
      return;
    }
    const deltaX = event.clientX - pointerPosition.x;
    const deltaY = event.clientY - pointerPosition.y;
    pointerPosition = {x:event.clientX,y:event.clientY};
    cameraAzimuth -= deltaX * .006;
    cameraPolar = clamp(cameraPolar + deltaY * .005, .2, 1.48);
    updateCamera();
    drawFrame();
  });
  renderer.domElement.addEventListener("pointerup",function() { pointerPosition = null; });
  renderer.domElement.addEventListener("pointercancel",function() { pointerPosition = null; });
  renderer.domElement.addEventListener("wheel",function(event) {
    event.preventDefault();
    cameraDistance = clamp(cameraDistance * Math.exp(event.deltaY * .001),minimumCameraDistance,maximumCameraDistance);
    updateCamera();
    drawFrame();
  },{passive:false});

  document.getElementById("reset3DViewButton").addEventListener("click",resetCamera);
  resizeRenderer();
}

function resizeRenderer() {
  if (!renderer || !camera) {
    return;
  }
  const host = document.getElementById("floor3dCanvas");
  const width = host.clientWidth;
  const height = host.clientHeight;
  if (width < 1 || height < 1) {
    return;
  }
  renderer.setSize(width,height,false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  drawFrame();
}

function drawFrame() {
  if (renderer && scene && camera) {
    renderer.render(scene,camera);
  }
}

function updateCamera() {
  if (!camera || !cameraTarget) {
    return;
  }
  const horizontalDistance = cameraDistance * Math.sin(cameraPolar);
  camera.position.set(
    cameraTarget.x + horizontalDistance * Math.sin(cameraAzimuth),
    cameraTarget.y + cameraDistance * Math.cos(cameraPolar),
    cameraTarget.z + horizontalDistance * Math.cos(cameraAzimuth)
  );
  camera.lookAt(cameraTarget);
  camera.far = Math.max(5000,cameraDistance * 8);
  camera.updateProjectionMatrix();
}

function resetCamera() {
  cameraAzimuth = Math.PI / 4;
  cameraPolar = 1;
  cameraDistance = initialCameraDistance;
  updateCamera();
  drawFrame();
}

function clearModel() {
  while (modelGroup.children.length > 0) {
    const object = modelGroup.children[0];
    modelGroup.remove(object);
    object.traverse(function(child) {
      if (child.geometry) {
        child.geometry.dispose();
      }
    });
  }
}

function makeRegions(floor) {
  const regions = [];
  floor.blocks.forEach(function(block) {
    const blockX = sumBefore(floor.colWidths,block.col);
    const blockZ = sumBefore(floor.rowHeights,block.row);
    const blockWidth = sum(floor.colWidths.slice(block.col,block.col + block.spanCols));
    const blockDepth = sum(floor.rowHeights.slice(block.row,block.row + block.spanRows));
    const parts = Array.isArray(block.parts) && block.parts.length ? block.parts : [block];

    parts.forEach(function(part) {
      const isPart = part !== block;
      const x0 = blockX + (isPart ? part.x * blockWidth : 0);
      const z0 = blockZ + (isPart ? part.y * blockDepth : 0);
      const width = blockWidth * (isPart ? part.width : 1);
      const depth = blockDepth * (isPart ? part.height : 1);
      regions.push({block:part,x0:x0,z0:z0,x1:x0 + width,z1:z0 + depth});
    });
  });
  return regions;
}

function isStairRegion(region) {
  const block = region.block;
  return block.type === "stairs" || block.type === "stair" || /\bstair(?:s|case)?\b/i.test(String(block.name || ""));
}

function createFloorTile(region) {
  if (region.block.type === "blank" || isStairRegion(region)) {
    return;
  }
  const width = region.x1 - region.x0;
  const depth = region.z1 - region.z0;
  const variant=region.block.type==="restroom"?restroomVariant(region.block.name):null;
  const materialKey=variant?"restroom"+variant[0].toUpperCase()+variant.slice(1):region.block.type;
  const tile = new three.Mesh(new three.PlaneGeometry(width,depth),materials.blocks[materialKey] || materials.blocks.room);
  tile.rotation.x = -Math.PI / 2;
  tile.position.set((region.x0 + region.x1) / 2,-.035,(region.z0 + region.z1) / 2);
  modelGroup.add(tile);
}

function stairPoint(region,side,edgePosition) {
  if (side === "north") {
    return {x:region.x0 + (region.x1 - region.x0) * edgePosition,z:region.z0};
  }
  if (side === "east") {
    return {x:region.x1,z:region.z0 + (region.z1 - region.z0) * edgePosition};
  }
  if (side === "west") {
    return {x:region.x0,z:region.z0 + (region.z1 - region.z0) * edgePosition};
  }
  return {x:region.x0 + (region.x1 - region.x0) * edgePosition,z:region.z1};
}

function createStaircase(region) {
  const block = region.block;
  const startSide = block.stairStartSide || "south";
  const endSide = block.stairEndSide || "north";
  const sameSide = startSide === endSide;
  const start = stairPoint(region,startSide,sameSide ? .32 : .5);
  const end = stairPoint(region,endSide,sameSide ? .68 : .5);
  const deltaX = end.x - start.x;
  const deltaZ = end.z - start.z;
  const runLength = Math.hypot(deltaX,deltaZ);
  if (runLength < .1) {
    return;
  }

  const stepCount = clamp(Math.floor(runLength / STAIR_TREAD_DEPTH),4,20);
  const stepRun = runLength / stepCount;
  const stairWidth = Math.min(region.x1 - region.x0,region.z1 - region.z0) * .62;
  const rotation = Math.atan2(deltaX,deltaZ);
  const isDescending = block.stairDirection === "down";

  for (let index = 0; index < stepCount; index += 1) {
    const progress = (index + .5) / stepCount;
    const topHeight = STAIR_TOTAL_RISE * (isDescending ? 1 - index / stepCount : (index + 1) / stepCount);
    const geometry = new three.BoxGeometry(stairWidth,topHeight,stepRun + .015);
    const step = new three.Mesh(geometry,materials.stair);
    step.position.set(
      start.x + deltaX * progress,
      topHeight / 2,
      start.z + deltaZ * progress
    );
    step.rotation.y = rotation;
    modelGroup.add(step);
  }
}

function edgeOpenings(block, side, orientation, start, end) {
  const openings = [];
  [
    {collection:block.doors || [],kind:"door"},
    {collection:block.windows || [],kind:"window"}
  ].forEach(function(group) {
    group.collection.forEach(function(opening) {
      if (opening.side !== side) {
        return;
      }
      const length = end - start;
      const rawPosition = Number(opening.position);
      const position = clamp(Number.isFinite(rawPosition) ? rawPosition : .5,0,1);
      const rawWidth = Number(opening.width);
      const width = Math.min(length,Math.max(.2,Number.isFinite(rawWidth) ? rawWidth : .9));
      openings.push({kind:group.kind,center:start + length * position,width:width,orientation:orientation});
    });
  });
  return openings;
}

function mergeBaseName(name) {
  return String(name || "").trim().replace(/\s*·\s*(left|right|top|bottom)\s+half\s*$/i,"").trim();
}

function sameMergeIdentity(first,second) {
  if (!first || !second || first.type !== second.type || first.type === "blank") {
    return false;
  }
  return mergeBaseName(first.name).toLocaleLowerCase() === mergeBaseName(second.name).toLocaleLowerCase();
}

function sharedRegionEdge(first,second) {
  const epsilon = 1e-8;
  let start;
  let end;

  if (Math.abs(first.x1 - second.x0) < epsilon || Math.abs(second.x1 - first.x0) < epsilon) {
    start = Math.max(first.z0,second.z0);
    end = Math.min(first.z1,second.z1);
    if (end > start) {
      return {orientation:"vertical",coordinate:Math.abs(first.x1 - second.x0) < epsilon ? first.x1 : second.x1,start:start,end:end};
    }
  }

  if (Math.abs(first.z1 - second.z0) < epsilon || Math.abs(second.z1 - first.z0) < epsilon) {
    start = Math.max(first.x0,second.x0);
    end = Math.min(first.x1,second.x1);
    if (end > start) {
      return {orientation:"horizontal",coordinate:Math.abs(first.z1 - second.z0) < epsilon ? first.z1 : second.z1,start:start,end:end};
    }
  }

  return null;
}

function collectMergedSeams(regions) {
  const seams = new Map();
  for (let firstIndex = 0; firstIndex < regions.length; firstIndex += 1) {
    const first = regions[firstIndex];
    const groupId = first.block.mergeGroupId;
    if (!groupId) {
      continue;
    }

    for (let secondIndex = firstIndex + 1; secondIndex < regions.length; secondIndex += 1) {
      const second = regions[secondIndex];
      if (second.block.mergeGroupId !== groupId || !sameMergeIdentity(first.block,second.block)) {
        continue;
      }
      const edge = sharedRegionEdge(first,second);
      if (!edge) {
        continue;
      }
      const key = edge.orientation + ":" + edge.coordinate.toFixed(4);
      if (!seams.has(key)) {
        seams.set(key,[]);
      }
      seams.get(key).push({start:edge.start,end:edge.end});
    }
  }
  return seams;
}

function collectWallSideSegments(regions,property) {
  const segmentsByEdge = new Map();
  const sideEdges = {
    north:function(region) { return {orientation:"horizontal",coordinate:region.z0,start:region.x0,end:region.x1}; },
    east:function(region) { return {orientation:"vertical",coordinate:region.x1,start:region.z0,end:region.z1}; },
    south:function(region) { return {orientation:"horizontal",coordinate:region.z1,start:region.x0,end:region.x1}; },
    west:function(region) { return {orientation:"vertical",coordinate:region.x0,start:region.z0,end:region.z1}; }
  };

  regions.forEach(function(region) {
    (region.block[property] || []).forEach(function(side) {
      const edgeFactory = sideEdges[side];
      if (!edgeFactory) {
        return;
      }
      const edge = edgeFactory(region);
      const key = edge.orientation + ":" + edge.coordinate.toFixed(4);
      if (!segmentsByEdge.has(key)) {
        segmentsByEdge.set(key,[]);
      }
      segmentsByEdge.get(key).push({start:edge.start,end:edge.end});
    });
  });

  return segmentsByEdge;
}

function subtractMergedSeams(start,end,seams) {
  let visibleSegments = [{start:start,end:end}];
  seams.forEach(function(seam) {
    const nextSegments = [];
    visibleSegments.forEach(function(segment) {
      const overlapStart = Math.max(segment.start,seam.start);
      const overlapEnd = Math.min(segment.end,seam.end);
      if (overlapEnd - overlapStart < .001) {
        nextSegments.push(segment);
        return;
      }
      if (overlapStart - segment.start >= .001) {
        nextSegments.push({start:segment.start,end:overlapStart});
      }
      if (segment.end - overlapEnd >= .001) {
        nextSegments.push({start:overlapEnd,end:segment.end});
      }
    });
    visibleSegments = nextSegments;
  });
  return visibleSegments;
}

function excludeWallOverrides(hiddenSegments,addedSegments) {
  let remaining = hiddenSegments.slice();
  addedSegments.forEach(function(added) {
    const next = [];
    remaining.forEach(function(hidden) {
      const overlapStart = Math.max(hidden.start,added.start);
      const overlapEnd = Math.min(hidden.end,added.end);
      if (overlapEnd - overlapStart < .001) {
        next.push(hidden);
        return;
      }
      if (overlapStart - hidden.start >= .001) {
        next.push({start:hidden.start,end:overlapStart});
      }
      if (hidden.end - overlapEnd >= .001) {
        next.push({start:overlapEnd,end:hidden.end});
      }
    });
    remaining = next;
  });
  return remaining;
}

function collectWalls(regions) {
  const groups = new Map();
  const mergedSeams = collectMergedSeams(regions);
  const removedWalls = collectWallSideSegments(regions,"openWalls");
  const addedWalls = collectWallSideSegments(regions,"addedWalls");
  const stairOpenings = new Map();

  function addStairOpening(orientation,coordinate,start,end) {
    const key = orientation + ":" + coordinate.toFixed(4);
    if (!stairOpenings.has(key)) {
      stairOpenings.set(key,[]);
    }
    stairOpenings.get(key).push({start:start,end:end});
  }

  regions.forEach(function(region) {
    if (!isStairRegion(region)) {
      return;
    }
    addStairOpening("horizontal",region.z0,region.x0,region.x1);
    addStairOpening("horizontal",region.z1,region.x0,region.x1);
    addStairOpening("vertical",region.x0,region.z0,region.z1);
    addStairOpening("vertical",region.x1,region.z0,region.z1);
  });

  function addEdge(orientation,coordinate,start,end,openings) {
    if (end - start < .001) {
      return;
    }
    const key = orientation + ":" + coordinate.toFixed(4);
    const hiddenSegments = (mergedSeams.get(key) || []).concat(stairOpenings.get(key) || [],removedWalls.get(key) || []);
    const effectiveHiddenSegments = excludeWallOverrides(hiddenSegments,addedWalls.get(key) || []);
    const visibleSegments = subtractMergedSeams(start,end,effectiveHiddenSegments);
    visibleSegments.forEach(function(segment) {
      if (!groups.has(key)) {
        groups.set(key,{orientation:orientation,coordinate:coordinate,segments:[]});
      }
      const segmentOpenings = openings.filter(function(opening) {
        return opening.center >= segment.start - .0001 && opening.center <= segment.end + .0001;
      });
      groups.get(key).segments.push({start:segment.start,end:segment.end,openings:segmentOpenings});
    });
  }

  regions.forEach(function(region) {
    if (region.block.type === "blank") {
      return;
    }
    const addedWallsForBlock = new Set(region.block.addedWalls || []);
    if (!isStairRegion(region) || addedWallsForBlock.has("north")) {
      addEdge("horizontal",region.z0,region.x0,region.x1,edgeOpenings(region.block,"north","horizontal",region.x0,region.x1));
    }
    if (!isStairRegion(region) || addedWallsForBlock.has("south")) {
      addEdge("horizontal",region.z1,region.x0,region.x1,edgeOpenings(region.block,"south","horizontal",region.x0,region.x1));
    }
    if (!isStairRegion(region) || addedWallsForBlock.has("west")) {
      addEdge("vertical",region.x0,region.z0,region.z1,edgeOpenings(region.block,"west","vertical",region.z0,region.z1));
    }
    if (!isStairRegion(region) || addedWallsForBlock.has("east")) {
      addEdge("vertical",region.x1,region.z0,region.z1,edgeOpenings(region.block,"east","vertical",region.z0,region.z1));
    }
  });

  const walls = [];
  groups.forEach(function(group) {
    group.segments.sort(function(first,second) { return first.start - second.start; });
    const merged = [];
    group.segments.forEach(function(segment) {
      const last = merged[merged.length - 1];
      if (last && segment.start <= last.end + .0001) {
        last.end = Math.max(last.end,segment.end);
        last.openings.push.apply(last.openings,segment.openings);
      } else {
        merged.push({start:segment.start,end:segment.end,openings:segment.openings.slice()});
      }
    });
    merged.forEach(function(segment) {
      const seenOpenings = new Set();
      segment.openings = segment.openings.filter(function(opening) {
        const key = [opening.kind,opening.center.toFixed(3),opening.width.toFixed(3)].join(":");
        if (seenOpenings.has(key)) {
          return false;
        }
        seenOpenings.add(key);
        return true;
      });
      walls.push({orientation:group.orientation,coordinate:group.coordinate,start:segment.start,end:segment.end,openings:segment.openings});
    });
  });
  return walls;
}

function addWallSection(wall,start,end,bottom,top) {
  if (end - start < .001 || top - bottom < .001) {
    return;
  }
  const length = end - start;
  const height = top - bottom;
  const geometry = wall.orientation === "horizontal"
    ? new three.BoxGeometry(length,height,WALL_THICKNESS)
    : new three.BoxGeometry(WALL_THICKNESS,height,length);
  const mesh = new three.Mesh(geometry,materials.wall);
  const alongCenter = wall.start + (start + end) / 2;
  if (wall.orientation === "horizontal") {
    mesh.position.set(alongCenter,(bottom + top) / 2,wall.coordinate);
  } else {
    mesh.position.set(wall.coordinate,(bottom + top) / 2,alongCenter);
  }
  modelGroup.add(mesh);
}

function addOpeningObject(wall,opening,start,end) {
  const width = end - start;
  if (width < .05) {
    return;
  }
  const isDoor = opening.kind === "door";
  const height = isDoor ? DOOR_HEIGHT : WINDOW_HEIGHT;
  const bottom = isDoor ? 0 : WINDOW_SILL_HEIGHT;
  const geometry = wall.orientation === "horizontal"
    ? new three.BoxGeometry(width,height,isDoor ? .045 : .035)
    : new three.BoxGeometry(isDoor ? .045 : .035,height,width);
  const mesh = new three.Mesh(geometry,isDoor ? materials.door : materials.window);
  const alongCenter = wall.start + (start + end) / 2;
  if (wall.orientation === "horizontal") {
    mesh.position.set(alongCenter,bottom + height / 2,wall.coordinate);
  } else {
    mesh.position.set(wall.coordinate,bottom + height / 2,alongCenter);
  }
  modelGroup.add(mesh);
}

function createWall(wall) {
  const length = wall.end - wall.start;
  const openings = wall.openings.map(function(opening) {
    const width = Math.min(length,opening.width);
    const center = opening.center - wall.start;
    return {
      kind:opening.kind,
      start:clamp(center - width / 2,0,length),
      end:clamp(center + width / 2,0,length)
    };
  }).filter(function(opening) { return opening.end - opening.start > .05; });

  const breakpoints = [0,length];
  openings.forEach(function(opening) { breakpoints.push(opening.start,opening.end); });
  breakpoints.sort(function(first,second) { return first - second; });
  const uniqueBreakpoints = breakpoints.filter(function(value,index) {
    return index === 0 || Math.abs(value - breakpoints[index - 1]) > .0001;
  });

  for (let index = 0; index < uniqueBreakpoints.length - 1; index += 1) {
    const start = uniqueBreakpoints[index];
    const end = uniqueBreakpoints[index + 1];
    const midpoint = (start + end) / 2;
    const opening = openings.find(function(candidate) { return midpoint >= candidate.start && midpoint <= candidate.end; });
    if (!opening) {
      addWallSection(wall,start,end,0,WALL_HEIGHT);
    } else if (opening.kind === "door") {
      addWallSection(wall,start,end,DOOR_HEIGHT,WALL_HEIGHT);
    } else {
      addWallSection(wall,start,end,0,WINDOW_SILL_HEIGHT);
      addWallSection(wall,start,end,WINDOW_SILL_HEIGHT + WINDOW_HEIGHT,WALL_HEIGHT);
    }
  }

  openings.forEach(function(opening) { addOpeningObject(wall,opening,opening.start,opening.end); });
}

function buildFloor(data) {
  const floor = data.floor;
  const width = sum(floor.colWidths);
  const depth = sum(floor.rowHeights);
  const regions = makeRegions(floor);
  clearModel();

  regions.forEach(function(region) {
    if (isStairRegion(region)) {
      createStaircase(region);
      return;
    }
    createFloorTile(region);
  });
  collectWalls(regions).forEach(createWall);

  cameraTarget = new three.Vector3(width / 2,1.25,depth / 2);
  initialCameraDistance = Math.hypot(width,depth) * 1.45;
  minimumCameraDistance = Math.max(2,Math.min(width,depth) * .18);
  maximumCameraDistance = Math.max(100,Math.hypot(width,depth) * 4);
  cameraDistance = clamp(initialCameraDistance,minimumCameraDistance,maximumCameraDistance);
  camera.near = .1;
  updateCamera();
  resizeRenderer();

  const hasRooms = regions.some(function(region) { return region.block.type !== "blank"; });
  const stairCount = regions.filter(isStairRegion).length;
  setStatus(hasRooms
    ? data.floorLabel + " · 3 m walls, 2.1 m doors, default tinted windows, " + stairCount + " stair region" + (stairCount === 1 ? "" : "s") + " detected."
    : data.floorLabel + " is blank. Add blocks in 2D to create its 3D preview.");
  if (hasRooms && stairCount === 0) {
    setStatus(data.floorLabel + " · No stair regions detected. Set the block type to Stairs or include “stair” in its name.");
  }
}

async function updateViewer(data) {
  if (!data || !window.floorPlan3DActive) {
    return;
  }
  currentFloorLabel = data.floorLabel;
  setStatus("Loading " + currentFloorLabel + " 3D preview…");
  try {
    await loadThree();
    if (!renderer) {
      initializeViewer();
    }
    if (window.floorPlan3DActive) {
      buildFloor(data);
    }
  } catch (error) {
    setStatus("Could not load Three.js or start WebGL. Check your connection and browser support, then try again.");
  }
}

window.addEventListener("floor-plan-3d-update",function(event) { void updateViewer(event.detail); });

if (window.floorPlan3DActive && typeof window.getFloorPlan3DData === "function") {
  void updateViewer(window.getFloorPlan3DData());
}
