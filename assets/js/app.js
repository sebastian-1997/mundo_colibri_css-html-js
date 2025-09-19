// Importaciones principales
import * as THREE from "https://cdn.skypack.dev/three@0.129.0/build/three.module.js";
import { GLTFLoader } from "https://cdn.skypack.dev/three@0.129.0/examples/jsm/loaders/GLTFLoader.js";
import { gsap } from "https://cdn.skypack.dev/gsap";

// Variables globales
let colibri, mixer, currentAction;
let isScrolling = false;
let isInteracting = false;
let rafId;
let lastInteractionTime = 0;
const INTERACTION_COOLDOWN = 3000;
let currentScene = "banner";
let isInSequence = false;
let sequenceCompleted = {
  banner: false,
  intro: false,
  description: false
};

// Márgenes para que el colibrí no salga de la vista (en píxeles)
const VIEWPORT_MARGINS = {
  top: 80,     // No pasar por encima del header
  bottom: 100, // No llegar muy abajo
  left: 60,    // Margen izquierdo
  right: 60    // Margen derecho
};

// Límites de movimiento en coordenadas 3D (calculados dinámicamente)
let movementBounds = {
  x: { min: -4, max: 4 },
  y: { min: -2, max: 2 },
  z: { min: 1.5, max: 3.5 }
};

// Información de las imágenes para interacción precisa
const FLOWER_DATA = {
  banner: {
    id: "flower-1",
    selector: ".flower-1",
    normalPosition: { x: -3.5, y: 0.3, z: 2.0 },
    hoverPosition: { x: -3.0, y: 0.5, z: 1.8 }
  },
  intro: {
    id: "flower-2", 
    selector: ".flower-2",
    normalPosition: { x: 3.8, y: 0.2, z: 2.2 },
    hoverPosition: { x: 3.3, y: 0.4, z: 2.0 }
  },
  description: {
    id: "flower-3",
    selector: ".flower-3", 
    normalPosition: { x: -3.2, y: 0.1, z: 2.3 },
    hoverPosition: { x: -2.8, y: 0.3, z: 2.1 }
  }
};

// Inicialización de Three.js
const scene = new THREE.Scene();
scene.background = null;

const camera = new THREE.PerspectiveCamera(
  25,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 0, 13);

const renderer = new THREE.WebGLRenderer({ 
  alpha: true,
  antialias: true 
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// Iluminación
const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 2.8);
dirLight.position.set(10, 20, 15);
dirLight.castShadow = true;
scene.add(dirLight);

// Luces de acento
const pinkLight = new THREE.PointLight(0xff2a6d, 1.5, 20);
pinkLight.position.set(2, 3, 5);
scene.add(pinkLight);

const cyanLight = new THREE.PointLight(0x00e0ff, 1.5, 20);
cyanLight.position.set(-2, -1, 4);
scene.add(cyanLight);

const yellowLight = new THREE.PointLight(0xffde59, 1.2, 15);
yellowLight.position.set(0, 4, 3);
scene.add(yellowLight);

// Cargar modelo del colibrí
const loader = new GLTFLoader();
const clock = new THREE.Clock();

loader.load("/assets/animation/colibri.glb", (gltf) => {
  colibri = gltf.scene;
  colibri.scale.set(30, 30, 30);
  
  // Posición inicial fuera de pantalla
  colibri.position.set(0, -8, 3);
  colibri.rotation.set(0.3, 0, 0);

  // Materiales y vivacidad
  colibri.traverse((child) => {
    if (child.isMesh && child.material) {
      child.material.emissive = new THREE.Color(0x553333);
      child.material.emissiveIntensity = 0.4;
      child.material.metalness = 0.3;
      child.material.roughness = 0.4;
      child.material.envMapIntensity = 1.2;
      child.userData.originalMaterial = child.material;
    }
  });

  scene.add(colibri);

  // Sistema de animaciones
  mixer = new THREE.AnimationMixer(colibri);
  colibri.animations = gltf.animations || [];

  const playAnimation = (nameOrIndex, fade = 0.4) => {
    if (!mixer || !colibri.animations.length) return;
    
    let clip = null;
    if (typeof nameOrIndex === "string") {
      clip = colibri.animations.find((a) => a.name === nameOrIndex);
    } else if (typeof nameOrIndex === "number") {
      clip = colibri.animations[nameOrIndex];
    }
    if (!clip) clip = colibri.animations[0];
    
    const newAction = mixer.clipAction(clip);
    
    if (currentAction) {
      currentAction.crossFadeTo(newAction, fade, true);
    }
    
    newAction.reset().fadeIn(fade).play();
    currentAction = newAction;
    return newAction;
  };

  colibri.playAnimation = playAnimation;
  
  // Iniciar secuencia del banner
  startBannerSequence();
  
  // Iniciar otros comportamientos
  initScrollMovement();
  initImageInteractions();
  initIdleBehaviors();

  // Efecto de brillo periódico
  setInterval(() => {
    if (colibri && !isInSequence) {
      highlightHummingbird();
    }
  }, 3000);
});

// FUNCIÓN PARA LIMITAR MOVIMIENTO DENTRO DE LOS BORDES
function enforceMovementBounds() {
  if (!colibri) return;
  
  colibri.position.x = THREE.MathUtils.clamp(
    colibri.position.x, 
    movementBounds.x.min, 
    movementBounds.x.max
  );
  
  colibri.position.y = THREE.MathUtils.clamp(
    colibri.position.y, 
    movementBounds.y.min, 
    movementBounds.y.max
  );
  
  colibri.position.z = THREE.MathUtils.clamp(
    colibri.position.z, 
    movementBounds.z.min, 
    movementBounds.z.max
  );
}

// ACTUALIZAR LÍMITES AL REDIMENSIONAR
function updateMovementBounds() {
  const aspectRatio = window.innerWidth / window.innerHeight;
  
  movementBounds = {
    x: { 
      min: -4 * aspectRatio, 
      max: 4 * aspectRatio 
    },
    y: { 
      min: -2.5, 
      max: 2.2 
    },
    z: { 
      min: 1.5, 
      max: 3.5 
    }
  };
}

// EFECTO DE RESALTADO
function highlightHummingbird() {
  if (!colibri) return;
  
  colibri.traverse((child) => {
    if (child.isMesh && child.userData.originalMaterial) {
      if (!child.userData.originalEmissive) {
        child.userData.originalEmissive = child.material.emissiveIntensity;
      }

      gsap.to(child.material, {
        emissiveIntensity: 0.8,
        duration: 0.5,
        ease: "power1.out",
        onComplete: () => {
          gsap.to(child.material, {
            emissiveIntensity: child.userData.originalEmissive || 0.4,
            duration: 1.5,
            ease: "power1.in",
          });
        },
      });
    }
  });
}

// POSICIONES POR SECCIÓN
const arrPositionModel = [
  {
    id: "banner",
    pos: { x: 0, y: -1, z: 2.8 },
    rot: { x: 0.3, y: 0, z: 0 },
    scale: { x: 30, y: 30, z: 30 },
  },
  {
    id: "intro",
    pos: { x: -2.5, y: 0.3, z: 2.5 },
    rot: { x: 0.2, y: -0.6, z: 0 },
    scale: { x: 28, y: 28, z: 28 },
  },
  {
    id: "description",
    pos: { x: 2.5, y: 0.2, z: 2.4 },
    rot: { x: 0.3, y: 0.6, z: 0 },
    scale: { x: 32, y: 32, z: 32 },
  }
];

// SECUENCIA PARA EL BANNER
function startBannerSequence() {
  if (!colibri || isInSequence) return;

  isInSequence = true;
  currentScene = "banner";

  // 1. ENTRADA DESDE ABAJO
  gsap.to(colibri.position, {
    x: 0,
    y: -1,
    z: 2.8,
    duration: 2.5,
    ease: "power2.out",
    onStart: () => {
      if (colibri.playAnimation) {
        colibri.playAnimation(1, 0.3); // Animación de vuelo
      }
    },
    onComplete: () => {
      // 2. PAUSA BREVE y luego volar hacia la flor
      setTimeout(() => {
        flyToFlower("banner");
      }, 1500);
    },
  });

  gsap.to(colibri.rotation, {
    x: 0.3,
    y: 0,
    z: 0,
    duration: 2.0,
    ease: "power2.out",
  });
}

// FUNCIÓN GENÉRICA PARA VOLAR HACIA FLORES
function flyToFlower(section) {
  if (!colibri || !FLOWER_DATA[section]) return;
  
  const flower = FLOWER_DATA[section];
  
  gsap.to(colibri.position, {
    ...flower.normalPosition,
    duration: 2.0,
    ease: "sine.inOut",
    onStart: () => {
      if (colibri.playAnimation) {
        colibri.playAnimation(2, 0.2); // Animación de alimentación
      }
    },
    onComplete: () => {
      simulateFeeding(section);
    }
  });

  // Calcular rotación hacia la flor
  const targetRotation = {
    x: 0.2,
    y: Math.atan2(
      flower.normalPosition.x - colibri.position.x,
      flower.normalPosition.z - colibri.position.z
    ),
    z: 0.1
  };

  gsap.to(colibri.rotation, {
    ...targetRotation,
    duration: 1.8,
    ease: "sine.inOut"
  });
}

// SIMULAR ALIMENTACIÓN
function simulateFeeding(section) {
  if (!colibri) return;
  
  const flower = FLOWER_DATA[section];
  
  const feedingMovement = gsap.timeline({repeat: 2})
    .to(colibri.position, {
      z: flower.hoverPosition.z,
      duration: 0.8,
      ease: "sine.inOut"
    })
    .to(colibri.position, {
      z: flower.normalPosition.z,
      duration: 0.8,
      ease: "sine.inOut"
    });
  
  feedingMovement.eventCallback("onComplete", () => {
    finishSequence(section);
  });
}

// FINALIZAR SECUENCIA
function finishSequence(section) {
  isInSequence = false;
  sequenceCompleted[section] = true;
  
  if (colibri.playAnimation) {
    colibri.playAnimation(0, 0.5); // Animación de reposo
  }
  
  highlightHummingbird();
}

// MOVIMIENTO CON SCROLL
function initScrollMovement() {
  let scrollTimeout;
  
  const handleScroll = () => {
    if (!colibri || isInSequence) return;
    
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      processScroll();
    }, 100);
  };

  const processScroll = () => {
    const sections = document.querySelectorAll(".section");
    let currentSection;
    
    sections.forEach((section) => {
      const rect = section.getBoundingClientRect();
      if (rect.top <= window.innerHeight / 3 && rect.bottom >= window.innerHeight / 3) {
        currentSection = section.id;
      }
    });

    if (currentSection && currentSection !== currentScene) {
      currentScene = currentSection;
      
      // Iniciar secuencia automáticamente para secciones con flores
      if (currentSection === "intro" && !sequenceCompleted.intro) {
        startSectionSequence("intro");
      } else if (currentSection === "description" && !sequenceCompleted.description) {
        startSectionSequence("description");
      }
      
      // Movimiento normal entre secciones
      const idx = arrPositionModel.findIndex((val) => val.id === currentSection);
      if (idx >= 0 && !isScrolling && !isInteracting) {
        moveToSection(currentSection);
      }
    }
  };

  window.addEventListener("scroll", handleScroll);
  processScroll(); // Procesar posición inicial
}

// INICIAR SECUENCIA DE SECCIÓN
function startSectionSequence(section) {
  if (!colibri || isInSequence || sequenceCompleted[section]) return;

  isInSequence = true;
  currentScene = section;

  const targetPos = arrPositionModel.find((val) => val.id === section);
  if (!targetPos) return;

  gsap.to(colibri.position, {
    ...targetPos.pos,
    duration: 2.0,
    ease: "sine.inOut",
    onStart: () => {
      if (colibri.playAnimation) {
        colibri.playAnimation(1, 0.3);
      }
    },
    onComplete: () => {
      setTimeout(() => {
        flyToFlower(section);
      }, 1000);
    }
  });

  gsap.to(colibri.rotation, {
    ...targetPos.rot,
    duration: 1.8,
    ease: "sine.inOut",
  });
}

// MOVER A SECCIÓN
function moveToSection(section) {
  if (!colibri || isInteracting) return;

  isScrolling = true;
  const target = arrPositionModel.find((val) => val.id === section);
  if (!target) return;

  if (colibri.playAnimation) {
    colibri.playAnimation(1, 0.3);
  }

  gsap.to(colibri.position, {
    ...target.pos,
    duration: 2.0,
    ease: "sine.inOut",
    onComplete: () => {
      isScrolling = false;
      if (colibri.playAnimation) {
        setTimeout(() => colibri.playAnimation(0, 0.4), 500);
      }
    }
  });

  gsap.to(colibri.rotation, {
    ...target.rot,
    duration: 1.8,
    ease: "sine.inOut"
  });
}

// INTERACCIÓN CON IMÁGENES
function initImageInteractions() {
  // Habilitar eventos de puntero en las imágenes
  document.querySelectorAll('.decorate').forEach(img => {
    img.style.pointerEvents = 'auto';
  });

  Object.keys(FLOWER_DATA).forEach(section => {
    const flowerInfo = FLOWER_DATA[section];
    const flowerElement = document.querySelector(flowerInfo.selector);
    
    if (flowerElement) {
      // Interacción al pasar el mouse
      flowerElement.addEventListener('mouseenter', () => {
        if (colibri && !isScrolling && !isInteracting && !isInSequence &&
            Date.now() - lastInteractionTime > INTERACTION_COOLDOWN &&
            currentScene === section) {
          
          interactWithFlower(section);
        }
      });

      // Interacción al hacer click
      flowerElement.addEventListener('click', () => {
        if (colibri && !isScrolling && !isInteracting && !isInSequence) {
          interactWithFlower(section);
        }
      });
    }
  });
}

// INTERACTUAR CON FLOR
function interactWithFlower(section) {
  if (!colibri || !FLOWER_DATA[section]) return;
  
  isInteracting = true;
  lastInteractionTime = Date.now();
  const flower = FLOWER_DATA[section];
  
  if (colibri.playAnimation) {
    colibri.playAnimation(2, 0.2);
  }
  
  gsap.to(colibri.position, {
    ...flower.hoverPosition,
    duration: 1.5,
    ease: "sine.out",
    onComplete: () => {
      setTimeout(() => {
        returnToSectionPosition();
      }, 1200);
    }
  });
  
  highlightHummingbird();
}

// VOLVER A POSICIÓN DE SECCIÓN
function returnToSectionPosition() {
  if (!colibri || isScrolling) return;

  const target = arrPositionModel.find((val) => val.id === currentScene);
  if (target) {
    gsap.to(colibri.position, {
      ...target.pos,
      duration: 1.8,
      ease: "sine.out",
      onComplete: () => {
        isInteracting = false;
        if (colibri.playAnimation) {
          colibri.playAnimation(0, 0.4);
        }
      },
    });

    gsap.to(colibri.rotation, {
      ...target.rot,
      duration: 1.5,
      ease: "sine.out",
    });
  }
}

// COMPORTAMIENTOS DE ESPERA
function initIdleBehaviors() {
  setInterval(() => {
    if (colibri && !isInteracting && !isScrolling && !isInSequence &&
        Date.now() - lastInteractionTime > 5000) {
      performIdleMovement();
    }
  }, 8000);
}

function performIdleMovement() {
  if (!colibri || isInteracting) return;

  isInteracting = true;

  const randomX = Math.random() * (movementBounds.x.max - movementBounds.x.min) + movementBounds.x.min;
  const randomY = Math.random() * (movementBounds.y.max - movementBounds.y.min) + movementBounds.y.min;
  const randomZ = Math.random() * 0.5 + 2.5;

  gsap.to(colibri.position, {
    x: randomX,
    y: randomY,
    z: randomZ,
    duration: 3 + Math.random() * 2,
    ease: "sine.inOut",
    onStart: () => {
      if (colibri.playAnimation) {
        colibri.playAnimation(1, 0.3);
      }
    },
    onComplete: () => {
      isInteracting = false;
      if (colibri.playAnimation) {
        colibri.playAnimation(0, 0.4);
      }
    },
  });
}

// BUCLE DE RENDERIZADO
function animate() {
  rafId = requestAnimationFrame(animate);

  const delta = clock.getDelta();
  if (mixer) mixer.update(delta);
  
  // Aplicar límites de movimiento
  enforceMovementBounds();

  // Movimiento sutil de flotación
  if (colibri && !isScrolling && !isInteracting && !isInSequence) {
    const time = performance.now() * 0.002;
    colibri.position.y += Math.sin(time) * 0.004;
    colibri.rotation.z = Math.sin(time * 0.5) * 0.015;
  }

  renderer.render(scene, camera);
}

function initHeaderScrollEffect() {
  let lastScrollY = window.scrollY;
  const header = document.querySelector('header');
  const scrollThreshold = 50; // Pixeles de scroll para activar el efecto

  const handleScroll = () => {
    const currentScrollY = window.scrollY;
    
    if (currentScrollY > scrollThreshold) {
      header.classList.add('scrolled');
      
      // Efecto adicional: hacer el header aún más transparente cuanto más scroll
      const scrollPercent = Math.min(currentScrollY / 300, 0.7);
      header.style.background = `rgba(19, 24, 43, ${0.6 - scrollPercent * 0.3})`;
    } else {
      header.classList.remove('scrolled');
      header.style.background = ''; // Resetear al valor por defecto
    }

    // Efecto de esconder/mostrar al hacer scroll hacia arriba/abajo
    if (currentScrollY > lastScrollY && currentScrollY > 100) {
      header.style.transform = 'translateY(-100%)';
    } else {
      header.style.transform = 'translateY(0)';
    }

    lastScrollY = currentScrollY;
  };

  // Usar requestAnimationFrame para mejor performance
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        handleScroll();
        ticking = false;
      });
      ticking = true;
    }
  });

  // Inicializar estado
  handleScroll();
}


function initMobileMenu() {
  const menuToggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('nav ul');
  const body = document.body;

  if (menuToggle && nav) {
    menuToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      
      menuToggle.classList.toggle('active');
      nav.classList.toggle('active');
      
      // Agregar clase show después de un pequeño delay para la animación
      setTimeout(() => {
        if (nav.classList.contains('active')) {
          nav.classList.add('show');
          // Prevenir scroll del body cuando el menú está abierto
          body.style.overflow = 'hidden';
        } else {
          nav.classList.remove('show');
          // Restaurar scroll del body
          body.style.overflow = '';
        }
      }, 10);
    });

    // Cerrar menú al hacer clic en un enlace
    const navLinks = nav.querySelectorAll('a');
    navLinks.forEach(link => {
      link.addEventListener('click', () => {
        menuToggle.classList.remove('active');
        nav.classList.remove('active');
        nav.classList.remove('show');
        body.style.overflow = '';
      });
    });

    // Cerrar menú al hacer clic fuera
    document.addEventListener('click', (e) => {
      if (nav.classList.contains('active') && 
          !nav.contains(e.target) && 
          !menuToggle.contains(e.target)) {
        menuToggle.classList.remove('active');
        nav.classList.remove('active');
        nav.classList.remove('show');
        body.style.overflow = '';
      }
    });

    // Cerrar menú al redimensionar (si se cambia de móvil a desktop)
    window.addEventListener('resize', () => {
      if (window.innerWidth > 768 && nav.classList.contains('active')) {
        menuToggle.classList.remove('active');
        nav.classList.remove('active');
        nav.classList.remove('show');
        body.style.overflow = '';
      }
    });
  }
}


// INICIALIZACIÓN
function init() {
  initMobileMenu();
  initHeaderScrollEffect();
  updateMovementBounds();
  animate();
  initImageInteractions();
  initIdleBehaviors();
}

// EVENTOS
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateMovementBounds();
});



window.addEventListener("load", init);