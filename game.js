// Three.js is loaded globally from index.html

// DOM Elements
const scoreElement = document.getElementById('score');
const gameOverElement = document.getElementById('game-over');
const finalScoreElement = document.getElementById('final-score');
const restartButton = document.getElementById('restart-button');

// Game variables
let scene, camera, renderer;
let player, ground;
let obstacles = [];
let collectibles = [];
let fishes = [];
let score = 0;
let gameOver = false;
let gameSpeed = 0.22;
let initialGameSpeed = 0.22;
let speedIncreaseFactor = 0.0004; // Slower acceleration

// Player state
const playerSize = { width: 1, height: 1, depth: 1 };
const gravity = 0.015;
let isJumping = false;
let isCrouching = false;
let yVelocity = 0;
let jumpTimer = 0;
const JUMP_DURATION = 50; // in frames, less than 1 second
const EXTENDED_HEIGHT = 1.8; // How high the car "stretches"

// Lane state
const laneWidth = 1.5;
const lanes = [-laneWidth, 0, laneWidth];
let currentLaneIndex = 1; // Start in the middle lane

function init() {
    // Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a2a); // Dark blue night sky
    scene.fog = new THREE.Fog(0x0a0a2a, 15, 60);

    // Add stars
    const starGeometry = new THREE.BufferGeometry();
    const starMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1 });
    const starVertices = [];
    for (let i = 0; i < 10000; i++) {
        const x = (Math.random() - 0.5) * 200;
        const y = Math.random() * 100 + 5;
        const z = (Math.random() - 0.5) * 200;
        starVertices.push(x, y, z);
    }
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starVertices, 3));
    const stars = new THREE.Points(starGeometry, starMaterial);
    scene.add(stars);

    // Add Moon
    const moonGeometry = new THREE.SphereGeometry(5, 32, 32);
    const moonMaterial = new THREE.MeshStandardMaterial({ color: 0xfdfd96, emissive: 0xfdfd96 }); // Yellow moon
    const moon = new THREE.Mesh(moonGeometry, moonMaterial);
    moon.position.set(30, 40, -50); // Moved closer to be visible through fog
    scene.add(moon);

    // Camera setup
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 2.5, 5);

    // Renderer setup
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    // Lighting (dimmer for night)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.3); // Dimmed ambient light
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.5); // Dimmed directional light
    dirLight.position.set(5, 10, 7.5);
    dirLight.castShadow = true;
    scene.add(dirLight);

    // Ground & Runway
    const groundGeometry = new THREE.PlaneGeometry(100, 150, 1, 1);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x1c3d1c }); // Darker green
    ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    scene.add(ground);

    // Add Grass and Flowers
    const grassGeometry = new THREE.BoxGeometry(0.1, 0.5, 0.1);
    const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
    const flowerMaterial = new THREE.MeshStandardMaterial({ color: 0xff00ff }); // Magenta flowers

    for (let i = 0; i < 200; i++) {
        const x = (Math.random() - 0.5) * 90;
        const z = (Math.random() - 0.5) * 150;
        const x_abs = Math.abs(x);

        // Ensure not on runway (2 units wide from center) or rivers (5 to 15 units from center)
        if (x_abs > 2 && (x_abs < 5 || x_abs > 15)) {
             const grass = new THREE.Mesh(grassGeometry, grassMaterial);
             grass.position.set(x, 0.25, z);
             scene.add(grass);
        }

        if (i < 50) { // Fewer flowers
            const fx = (Math.random() - 0.5) * 90;
            const fz = (Math.random() - 0.5) * 150;
            const fx_abs = Math.abs(fx);
            if (fx_abs > 2 && (fx_abs < 5 || fx_abs > 15)) {
                const flower = new THREE.Mesh(grassGeometry, flowerMaterial);
                flower.position.set(fx, 0.25, fz);
                scene.add(flower);
            }
        }
    }

    // Runway strip
    const runwayGeometry = new THREE.PlaneGeometry(4, 150, 1, 1);
    const runwayMaterial = new THREE.MeshStandardMaterial({ color: 0x4f4f4f }); // Grey
    const runway = new THREE.Mesh(runwayGeometry, runwayMaterial);
    runway.rotation.x = -Math.PI / 2;
    runway.position.y = 0.01; // Slightly above ground to prevent z-fighting
    runway.receiveShadow = true;
    scene.add(runway);

    // Rivers
    const riverGeometry = new THREE.PlaneGeometry(10, 150);
    const riverMaterial = new THREE.MeshStandardMaterial({
        color: 0x1ca3ec,
        metalness: 0.8,
        roughness: 0.2,
        transparent: true,
        opacity: 0.8
    });
    const river1 = new THREE.Mesh(riverGeometry, riverMaterial);
    river1.rotation.x = -Math.PI / 2;
    river1.position.y = 0.005; // Place just above ground to prevent z-fighting
    river1.position.x = -10;
    scene.add(river1);

    const river2 = river1.clone();
    river2.position.x = 10;
    scene.add(river2);

    // Add Fish
    const fishGeometry = new THREE.ConeGeometry(0.1, 0.5, 8);
    fishGeometry.rotateX(Math.PI / 2);
    const fishMaterial = new THREE.MeshStandardMaterial({ color: 0xffa500 }); // Orange
    for (let i = 0; i < 15; i++) {
        const fish = new THREE.Mesh(fishGeometry, fishMaterial);
        const riverX = Math.random() > 0.5 ? 10 : -10;
        fish.position.set(
            riverX + (Math.random() - 0.5) * 8,
            -0.5,
            (Math.random() - 0.5) * 150
        );
        const fishData = {
            mesh: fish,
            speed: Math.random() * 0.1 + 0.05,
            direction: Math.random() > 0.5 ? 1 : -1
        };
        fishes.push(fishData);
        scene.add(fish);
    }

    // Lane lines
    const lineMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const lineGeometry = new THREE.PlaneGeometry(0.2, 3);
    for (let i = 0; i < 40; i++) {
        const line = new THREE.Mesh(lineGeometry, lineMaterial);
        line.rotation.x = -Math.PI / 2;
        line.position.set(0, 0.02, -i * 4); // 4 units apart
        line.receiveShadow = true;
        scene.add(line);
    }

    // Player (Car Model with Wheels)
    player = new THREE.Group();
    scene.add(player); // Add group to scene, will set position in animate loop

    const carBodyMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 }); // Red
    const carCabinMaterial = new THREE.MeshStandardMaterial({ color: 0xcccccc }); // Light Grey
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x111111 }); // Black

    const carWidth = playerSize.width * 0.7; // Make car narrower

    const wheelRadius = 0.2;
    const wheelWidth = 0.3;

    // Main Body
    const bodyHeight = 0.4;
    const bodyGeometry = new THREE.BoxGeometry(carWidth, bodyHeight, playerSize.depth * 1.8);
    const body = new THREE.Mesh(bodyGeometry, carBodyMaterial);
    body.position.y = wheelRadius + bodyHeight / 2;
    body.castShadow = true;
    player.add(body);

    // Cabin
    const cabinHeight = 0.4;
    const cabinGeometry = new THREE.BoxGeometry(carWidth * 0.8, cabinHeight, playerSize.depth * 0.8);
    const cabin = new THREE.Mesh(cabinGeometry, carCabinMaterial);
    cabin.position.y = body.position.y + bodyHeight / 2 + cabinHeight / 2;
    cabin.position.z = -0.2;
    cabin.castShadow = true;
    player.add(cabin);

    // Wheels
    const wheelGeometry = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 16);
    
    const wheelPositions = [
        { x: -carWidth / 2, z: 0.6 }, // Front-left
        { x: carWidth / 2, z: 0.6 },  // Front-right
        { x: -carWidth / 2, z: -0.6 },// Rear-left
        { x: carWidth / 2, z: -0.6 } // Rear-right
    ];

    wheelPositions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
        wheel.rotation.z = Math.PI / 2; // Rotate to align with car direction
        wheel.position.set(pos.x, wheelRadius, pos.z);
        wheel.castShadow = true;
        player.add(wheel);
    });

    // Event Listeners
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('resize', onWindowResize);
    restartButton.addEventListener('click', restartGame);

    // Start game
    animate();
}

function restartGame() {
    // Reset variables
    score = 0;
    gameSpeed = initialGameSpeed;
    gameOver = false;
    isJumping = false;
    isCrouching = false;
    yVelocity = 0;

    // Reset UI
    scoreElement.innerText = `分數: 0`;
    gameOverElement.style.display = 'none';

    // Clear obstacles
    obstacles.forEach(obstacle => scene.remove(obstacle.mesh));
    obstacles = [];

    // Reset player
    player.position.y = playerSize.height / 2;
    player.scale.y = 1;

    // Restart animation loop
    animate();
}

function handleKeyDown(event) {
    if (gameOver) return;

    switch (event.code) {
        case 'Space':
            if (!isJumping && !isCrouching) { // Prevent jumping while crouching
                isJumping = true;
                jumpTimer = JUMP_DURATION;
            }
            break;
        case 'ArrowDown':
            if (isJumping) {
                // End the jump early for a fast fall
                jumpTimer = 0;
            } else {
                isCrouching = true;
            }
            break;
        case 'ArrowLeft':
            if (currentLaneIndex > 0) {
                currentLaneIndex--;
            }
            break;
        case 'ArrowRight':
            if (currentLaneIndex < lanes.length - 1) {
                currentLaneIndex++;
            }
            break;
    }
}

function handleKeyUp(event) {
    if (event.code === 'ArrowDown') {
        isCrouching = false;
    }
}

function updateFishes() {
    fishes.forEach(fishData => {
        fishData.mesh.position.z += fishData.speed * fishData.direction;
        // Simple boundary check to turn around
        if (Math.abs(fishData.mesh.position.z) > 75) {
            fishData.direction *= -1;
            fishData.mesh.rotation.y += Math.PI; // Turn the mesh around
        }
    });
}

let obstacleSpawnTimer = 0;
let collectibleSpawnTimer = 120; // Start with a delay

function animate() {
    if (gameOver) {
        endGame();
        return;
    }

    requestAnimationFrame(animate);

    // Player lateral movement
    const targetX = lanes[currentLaneIndex];
    player.position.x += (targetX - player.position.x) * 0.1; // Smooth transition

    // Player physics (Stretching & Crouching)

    // Crouching
    const targetScaleY = isCrouching ? 0.5 : 1;
    player.scale.y += (targetScaleY - player.scale.y) * 0.2;

    // Stretching
    if (isJumping && jumpTimer > 0) {
        jumpTimer--;
    } else {
        isJumping = false;
    }

    const normalHeight = 0.2; // wheelRadius
    const targetHeight = isJumping ? EXTENDED_HEIGHT : normalHeight;
    player.position.y += (targetHeight - player.position.y) * 0.2; // Smooth transition

    // Obstacle spawning
    obstacleSpawnTimer -= 1;
    if (obstacleSpawnTimer <= 0) {
        spawnObstacle();
        obstacleSpawnTimer = Math.random() * 50 + 50 / (gameSpeed / initialGameSpeed);
    }

    // Collectible spawning
    collectibleSpawnTimer -= 1;
    if (collectibleSpawnTimer <= 0) {
        spawnCollectibles();
        collectibleSpawnTimer = Math.random() * 100 + 150 / (gameSpeed / initialGameSpeed);
    }

    // Update objects
    updateObstacles();
    updateCollectibles();
    updateFishes();

    // Increase game speed over time
    gameSpeed += speedIncreaseFactor;

    renderer.render(scene, camera);
}

function spawnObstacle() {
    const obstacleType = Math.floor(Math.random() * 4); // 0, 1 for simple, 2 for wall, 3 for gate

    // Simple Obstacles (Pillars)
    if (obstacleType <= 1) {
        const obstacleLane = Math.floor(Math.random() * 3);
        const isHurdle = Math.random() > 0.5;
        let obstacleGeometry;
        const geometryType = Math.floor(Math.random() * 3);
        switch (geometryType) {
            case 0: obstacleGeometry = new THREE.BoxGeometry(1, 1, 1); break;
            case 1: obstacleGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 16); break;
            case 2: obstacleGeometry = new THREE.ConeGeometry(0.6, 1, 16); break;
        }
        const obstacleMaterial = new THREE.MeshStandardMaterial({ color: 0x0000ff });
        const obstacle = new THREE.Mesh(obstacleGeometry, obstacleMaterial);
        obstacle.castShadow = true;
        const xPos = lanes[obstacleLane];
        if (isHurdle) {
            obstacle.scale.set(1.5, 1, 1.5);
            obstacle.position.set(xPos, 0.5, -60);
        } else {
            obstacle.scale.set(2, 0.5, 2);
            obstacle.position.set(xPos, 1.5, -60);
        }
        obstacles.push({ mesh: obstacle, scored: false });
        scene.add(obstacle);
    } 
    // Red Gate Obstacle (was Wall)
    else if (obstacleType === 2) {
        const openLane = Math.floor(Math.random() * 3); // Choose a random open lane
        const pillarGeometry = new THREE.BoxGeometry(laneWidth, 1.5, 0.5); // Each pillar is one lane wide
        const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0x880808 }); // Keep the red color

        for (let i = 0; i < 3; i++) {
            if (i !== openLane) {
                const pillar = new THREE.Mesh(pillarGeometry, pillarMaterial);
                pillar.castShadow = true;
                pillar.position.x = lanes[i]; // Position pillar in a blocked lane
                pillar.position.y = 0.75;
                pillar.position.z = -60;
                
                // To avoid double scoring, only one of the pillars is "scorable"
                const isScorable = (i === (openLane === 0 ? 1 : 0)); 
                obstacles.push({ mesh: pillar, scored: !isScorable });
                scene.add(pillar);
            }
        }
    } 
    // Gate Obstacle (New, stable method)
    else if (obstacleType === 3) {
        const openLane = Math.floor(Math.random() * 3);
        const pillarGeometry = new THREE.BoxGeometry(0.5, 3, 0.5);
        const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0x008080 });

        for (let i = 0; i < 3; i++) {
            if (i !== openLane) {
                const pillar = new THREE.Mesh(pillarGeometry, pillarMaterial);
                pillar.castShadow = true;
                pillar.position.x = lanes[i];
                pillar.position.y = 1.5;
                pillar.position.z = -60;
                // Only the first pillar of the gate is scorable to prevent double points
                const isScorable = (i === (openLane === 0 ? 1 : 0));
                obstacles.push({ mesh: pillar, scored: !isScorable });
                scene.add(pillar);
            }
        }
    }
}

function spawnCollectibles() {
    const lane = Math.floor(Math.random() * 3);
    const xPos = lanes[lane];
    const chainLength = 5;
    const spacing = 1.5;

    const coinGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16);
    const coinMaterial = new THREE.MeshStandardMaterial({ color: 0xffff00 });

    for (let i = 0; i < chainLength; i++) {
        const coin = new THREE.Mesh(coinGeometry, coinMaterial);
        coin.rotation.x = Math.PI / 2;
        coin.position.set(xPos, 0.5, -60 - (i * spacing));
        collectibles.push({ mesh: coin });
        scene.add(coin);
    }
}

const playerBox = new THREE.Box3();
const obstacleBox = new THREE.Box3();

function updateObstacles() {
    for (let i = obstacles.length - 1; i >= 0; i--) {
        const obstacle = obstacles[i];
        obstacle.mesh.position.z += gameSpeed;

        // Collision detection
        playerBox.setFromObject(player);
        obstacleBox.setFromObject(obstacle.mesh);
        if (playerBox.intersectsBox(obstacleBox)) {
            gameOver = true;
        }

        // Update score
        if (obstacle.mesh.position.z > player.position.z && !obstacle.scored) {
            score++;
            obstacle.scored = true;
            scoreElement.innerText = `分數: ${score}`;
        }

        // Remove off-screen obstacles
        if (obstacle.mesh.position.z > camera.position.z) {
            scene.remove(obstacle.mesh);
            obstacles.splice(i, 1);
        }
    }
}

function updateCollectibles() {
    for (let i = collectibles.length - 1; i >= 0; i--) {
        const collectible = collectibles[i];
        collectible.mesh.position.z += gameSpeed;

        // Collision detection with player
        playerBox.setFromObject(player);
        const collectibleBox = new THREE.Box3().setFromObject(collectible.mesh);
        if (playerBox.intersectsBox(collectibleBox)) {
            score += 5; // Add 5 points for a collectible
            scoreElement.innerText = `分數: ${score}`;
            scene.remove(collectible.mesh);
            collectibles.splice(i, 1);
            continue; // Move to next collectible
        }

        // Remove off-screen collectibles
        if (collectible.mesh.position.z > camera.position.z) {
            scene.remove(collectible.mesh);
            collectibles.splice(i, 1);
        }
    }
}

function endGame() {
    finalScoreElement.innerText = `你的分數: ${score}`;
    gameOverElement.style.display = 'block';
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- The game is started by index.html ---