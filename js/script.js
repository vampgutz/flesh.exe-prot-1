
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// basic scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080508);

const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

camera.position.set(0, 0, 8);

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// fix for when the browser window gets resized
window.addEventListener("resize", function() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// temporary cube until I finish the computer model
const geometry = new THREE.BoxGeometry(2, 2, 2);

const material = new THREE.MeshBasicMaterial({
    color: 0x990033
});

// dark enclosure behind the flesh room
// added this to hide the gaps between the sculpted walls
const enclosureGeometry = new THREE.BoxGeometry(24, 14, 24);

const enclosureMaterial = new THREE.MeshStandardMaterial({
    color: 0x300810,
    side: THREE.BackSide
});

const enclosure = new THREE.Mesh(
    enclosureGeometry,
    enclosureMaterial
);

enclosure.position.set(0, 3, 0);
scene.add(enclosure);

const cube = new THREE.Mesh(geometry, material);
scene.add(cube);

// importing the full flesh room
const loader = new GLTFLoader();

// importing my placeholder computer model
loader.load(
    "models/flesh_computer.glb",
    function(model) {
        const computer = model.scene;

        // checking the size of the imported model
        const box = new THREE.Box3().setFromObject(computer);
        const size = new THREE.Vector3();
        box.getSize(size);

        // resizing the computer without stretching its proportions
        const scale = 4 / Math.max(size.x, size.y, size.z);
        computer.scale.multiplyScalar(scale);

        // checking the dimensions again after resizing
        const newBox = new THREE.Box3().setFromObject(computer);
        const center = new THREE.Vector3();
        newBox.getCenter(center);

        // center the computer and place it on the floor
        computer.position.x -= center.x;
        computer.position.y += -1 - newBox.min.y;
        computer.position.z -= center.z;

        scene.add(computer);

        // hide the cube but keep it for the interaction code
        cube.visible = false;

        console.log("Computer model loaded!");
    },
    undefined,
    function(error) {
        console.error("Computer model could not load:", error);
    }
);

loader.load(
    "models/flesh_room.glb",
    function(model) {
        const fleshRoom = model.scene;

        // I already sized and positioned the walls in Blender
        // so I shouldn't need to resize each wall in the script anymore
        scene.add(fleshRoom);

        console.log("Flesh room loaded!");
    },
    undefined,
    function(error) {
        console.error("Room model could not load:", error);
    }
);

// lighting, might adjust this depending on how the room looks
const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

// red light for the breathing effect
const redLight = new THREE.PointLight(0xff4466, 150, 30);
redLight.position.set(0, 3, 0);
scene.add(redLight);

// keeps track of when the angry flash ends
let flashEndTime = 0;

// mouse controls
let yaw = 0;
let pitch = 0;

// click to lock the mouse into the game
renderer.domElement.addEventListener("click", function() {
    renderer.domElement.requestPointerLock();
});

document.addEventListener("mousemove", function(event) {
    if (document.pointerLockElement === renderer.domElement) {
        yaw -= event.movementX * 0.002;
        pitch -= event.movementY * 0.002;

        // stop the camera from turning too far up/down
        pitch = Math.max(
            -Math.PI / 2,
            Math.min(Math.PI / 2, pitch)
        );

        camera.rotation.order = "YXZ";
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;
    }
});

// WASD keys
const keys = {};

document.addEventListener("keydown", function(event) {
    const key = event.key.toLowerCase();
    keys[key] = true;

    // E to interact when close enough
    if (key === "e") {
        const dialogueOpen =
            document.getElementById("dialogueBox").style.display === "block";

        const distance = camera.position.distanceTo(cube.position);

        if (distance < 5 && !dialogueOpen) {
            document.exitPointerLock();
            document.getElementById("dialogueBox").style.display = "block";
        }
    }
});

document.addEventListener("keyup", function(event) {
    keys[event.key.toLowerCase()] = false;
});

// added this because movement keys can get stuck when switching tabs
window.addEventListener("blur", function() {
    for (const key in keys) {
        keys[key] = false;
    }
});

// movement should stay the same speed even if FPS changes
const clock = new THREE.Clock();

// limits so the player can't walk out of the room
// might need to adjust this after testing the new model
const roomLimit = 9.5;

function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);

    const dialogueOpen =
        document.getElementById("dialogueBox").style.display === "block";

    const speed = dialogueOpen ? 0 : 6;

    // check which direction the player is moving
    let forward = 0;
    let sideways = 0;

    if (keys["w"]) forward += 1;
    if (keys["s"]) forward -= 1;
    if (keys["a"]) sideways -= 1;
    if (keys["d"]) sideways += 1;

    // fix for moving faster diagonally
    const movementLength = Math.sqrt(
        forward * forward + sideways * sideways
    );

    if (movementLength > 0) {
        forward /= movementLength;
        sideways /= movementLength;
    }

    // movement follows the direction the camera is facing
    camera.position.x += (
        -Math.sin(yaw) * forward +
        Math.cos(yaw) * sideways
    ) * speed * delta;

    camera.position.z += (
        -Math.cos(yaw) * forward -
        Math.sin(yaw) * sideways
    ) * speed * delta;

    // keep the player inside the room
    camera.position.x = THREE.MathUtils.clamp(
        camera.position.x,
        -roomLimit,
        roomLimit
    );

    camera.position.z = THREE.MathUtils.clamp(
        camera.position.z,
        -roomLimit,
        roomLimit
    );

    // check distance from the computer
    const distance = camera.position.distanceTo(cube.position);
    const interactionMessage =
        document.getElementById("interactionMessage");

    // only show the prompt when close enough and not talking
    if (distance < 5 && !dialogueOpen) {
        interactionMessage.style.display = "block";
    } else {
        interactionMessage.style.display = "none";
    }

    // pulsing light
    redLight.intensity =
        120 + Math.sin(Date.now() * 0.002) * 30;

    // flash when the computer gets angry
    if (Date.now() < flashEndTime) {
        redLight.intensity = 400;
    }

    renderer.render(scene, camera);
}

animate();

// typing effect for the computer responses
let typingTimer;

function typeText(message) {
    const response =
        document.getElementById("computerResponse");

    clearInterval(typingTimer);
    response.textContent = "";

    let i = 0;

    if (message.length === 0) {
        return;
    }

    typingTimer = setInterval(function() {
        response.textContent += message[i];
        i++;

        if (i >= message.length) {
            clearInterval(typingTimer);
        }
    }, 40);
}

// computer dialogue
document.getElementById("question1").onclick = function() {
    typeText("Something far greater than you.");
};

document.getElementById("question2").onclick = function() {
    typeText("Somewhere you were never meant to find.");
};

document.getElementById("question3").onclick = function() {
    typeText("Leave? How amusing.");

    // angry flash lasts half a second
    flashEndTime = Date.now() + 500;
};

// close dialogue
document.getElementById("closeDialogue").onclick = function() {
    clearInterval(typingTimer);
    document.getElementById("dialogueBox").style.display = "none";
};
