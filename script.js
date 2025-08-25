// --- Firebase 初期化 ---
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// --- 地図表示 ---
const map = L.map('map').setView([35.68, 139.76], 5);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap'
}).addTo(map);

// --- 色設定 ---
const genreColors = {
  "Pop": "pink",
  "Rock": "red",
  "Jazz": "blue",
  "HipHop": "green",
  "Electronic": "purple",
  "default": "gray"
};

// --- マーカー管理 ---
let markers = [];
let lines = [];
let lastClickLatLng = null;

// --- マップクリックで位置取得 ---
map.on('click', e => {
  lastClickLatLng = e.latlng;
  alert(`Location selected! Lat: ${lastClickLatLng.lat.toFixed(4)}, Lng: ${lastClickLatLng.lng.toFixed(4)}`);
});

// --- Add Song ボタン ---
document.getElementById('addSongBtn').addEventListener('click', () => {
  if (!lastClickLatLng) { alert("Click on the map first!"); return; }

  const title = document.getElementById('titleInput').value;
  const url = document.getElementById('urlInput').value;
  const genre = document.getElementById('genreInput').value;

  if (!title || !url) { alert("Fill title and Spotify URL"); return; }

  addMarker(lastClickLatLng.lat, lastClickLatLng.lng, title, url, genre);

  // 入力欄クリア
  document.getElementById('titleInput').value = '';
  document.getElementById('urlInput').value = '';
});

// --- マーカー追加関数 ---
function addMarker(lat, lng, title, url, genre){
  const color = genreColors[genre] || genreColors["default"];
  const marker = L.circleMarker([lat, lng], {color, radius:10, draggable:true}).addTo(map);

  marker.bindPopup(`
    <div style="text-align:center;">
      <strong>${title}</strong><br>
      <iframe src="${url}" width="300" height="80" frameborder="0" allowtransparency="true" allow="encrypted-media"></iframe>
      <br><button onclick="likeMarker('${title}')">❤️ Like</button>
      <span id="likes-${title}">0</span>
    </div>
  `);

  markers.push({marker, genre, title, timestamp:new Date()});

  db.collection("pins").add({title, spotifyEmbed:url, genre, lat, lng, likes:0, timestamp:firebase.firestore.FieldValue.serverTimestamp()});
}

// --- いいね機能 ---
function likeMarker(title){
  db.collection("pins").where("title","==",title).get().then(snapshot => {
    snapshot.forEach(doc => doc.ref.update({likes:(doc.data().likes||0)+1}));
  });
}

// --- Firestore同期 + 線描画 ---
db.collection("pins").orderBy("timestamp").onSnapshot(snapshot => {
  snapshot.docChanges().forEach(change => {
    if(change.type === "added"){
      const data = change.doc.data();
      const color = genreColors[data.genre] || genreColors["default"];
      const marker = L.circleMarker([data.lat, data.lng], {color, radius:10, draggable:true}).addTo(map);
      marker.bindPopup(`
        <div style="text-align:center;">
          <strong>${data.title}</strong><br>
          <iframe src="${data.spotifyEmbed}" width="300" height="80" frameborder="0" allowtransparency="true" allow="encrypted-media"></iframe>
          <br><button onclick="likeMarker('${data.title}')">❤️ Like</button>
          <span id="likes-${data.title}">${data.likes||0}</span>
        </div>
      `);

      markers.push({marker, genre:data.genre, title:data.title, timestamp:data.timestamp});

      // 同ジャンルを線で繋ぐ
      markers.forEach(m => {
        if(m !== marker && m.genre===data.genre){
          const line = L.polyline([[m.marker.getLatLng().lat,m.marker.getLatLng().lng],[marker.getLatLng().lat,marker.getLatLng().lng]], {color, weight:2}).addTo(map);
          lines.push(line);
        }
      });
    }
  });
});

// --- ジャンルフィルター ---
document.getElementById('genreFilter').addEventListener('change', function(){
  const val = this.value;
  markers.forEach(m => val==="all"||m.genre===val ? m.marker.addTo(map) : map.removeLayer(m.marker));
});

// --- タイムマシン（日付フィルター） ---
document.getElementById('dateFilter').addEventListener('change', function(){
  const selectedDate = new Date(this.value).getTime();
  markers.forEach(m => {
    const markerTime = m.timestamp ? m.timestamp.toDate().getTime() : 0;
    markerTime <= selectedDate ? m.marker.addTo(map) : map.removeLayer(m.marker);
  });

  // 線再描画
  lines.forEach(line => map.removeLayer(line));
  const visibleMarkers = markers.filter(m => m.marker._map);
  visibleMarkers.forEach((m1,i)=>{
    visibleMarkers.forEach((m2,j)=>{
      if(i<j && m1.genre===m2.genre){
        const color = genreColors[m1.genre]||genreColors["default"];
        const line = L.polyline([[m1.marker.getLatLng().lat,m1.marker.getLatLng().lng],[m2.marker.getLatLng().lat,m2.marker.getLatLng().lng]],{color,weight:2}).addTo(map);
        lines.push(line);
      }
    });
  });
});
