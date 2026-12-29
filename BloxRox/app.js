const starterGames = [
  {id:'cloudtop',title:'Cloudtop Quest',description:'Chase the stars across a little island in the sky.',category:'Adventure',players:1284,creator:'pixelpanda',glyph:'☁️',colors:['#5965b9','#82bce0'],badge:'FAN FAVORITE'},
  {id:'starlight',title:'Starlight Skatepark',description:'Find your flow and skate under the neon sky.',category:'Chill',players:862,creator:'lumi',glyph:'🛹',colors:['#713a9b','#e477ae'],badge:'TRENDING'},
  {id:'tower',title:'Tower of Tiny Troubles',description:'Big jumps, tiny platforms. How far can you climb?',category:'Obby',players:706,creator:'mossy',glyph:'🧗',colors:['#c36954','#f4bd6d'],badge:'HOT'},
  {id:'moss',title:'Mosswood Hideaway',description:'A cozy little corner of the forest to call your own.',category:'Chill',players:591,creator:'fernfriend',glyph:'🍄',colors:['#3d826b','#abd483'],badge:''},
  {id:'neon',title:'Neon Drift District',description:'Race the sunset through a city that never sleeps.',category:'Racing',players:483,creator:'driftkid',glyph:'🏎️',colors:['#353e90','#40c6d3'],badge:'NEW'},
  {id:'pocket',title:'Pocket Planet Pals',description:'Meet friendly aliens and explore a tiny new planet.',category:'Adventure',players:402,creator:'orbit',glyph:'🪐',colors:['#5c4c9f','#e99bcd'],badge:''},
  {id:'cafe',title:'Cloud Nine Café',description:'Make something sweet and hang out with new friends.',category:'Social',players:318,creator:'sugarbyte',glyph:'☕',colors:['#a35c77','#f1b881'],badge:''},
  {id:'bounce',title:'Bounce House Blitz',description:'A bouncy, silly obstacle course. Bring your best jumps.',category:'Obby',players:276,creator:'boingboing',glyph:'🟣',colors:['#8c4ac1','#ed81be'],badge:''}
];
const storageKey='bloxrox.games.v1';
const avatarStorageKey='bloxrox.avatar.v1';
const profileBioStorageKey='bloxrox.profile.bio.v1';
const defaultAvatar={outfit:'#466fd0',face:'smile'};
const avatarColors=['#466fd0','#e75e63','#36a879','#9a68d4','#ef9b3d','#e8c950'];
const avatarFaces=['smile','happy','cool','sleepy','surprised','neutral'];
let avatarAppearance={...defaultAvatar};
let avatarDraft={...avatarAppearance};
try{
  const savedAvatar=JSON.parse(localStorage.getItem(avatarStorageKey)||'{}');
  if(avatarColors.includes(savedAvatar.outfit))avatarAppearance.outfit=savedAvatar.outfit;
  if(avatarFaces.includes(savedAvatar.face))avatarAppearance.face=savedAvatar.face;
}catch(error){console.error('Could not load the saved avatar appearance.',error)}
const grid=document.querySelector('#game-grid');
const searchInput=document.querySelector('#search-input');
const emptyState=document.querySelector('#empty-state');
let activeFilter='all';
let games=loadGames();

function loadGames(){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
    return [...saved,...starterGames];
  }catch(error){
    console.error('Could not load saved BloxRox games.',error);
    return [...starterGames];
  }
}
function saveGames(){
  try{
    localStorage.setItem(storageKey,JSON.stringify(games.filter(game=>game.createdByPlayer)));
  }catch(error){
    console.error('Could not save this BloxRox game.',error);
    throw new Error('Your browser storage is full. Try a smaller thumbnail.');
  }
}
function matchesFilter(game,filter){
  if(filter==='all')return true;
  if(filter==='Popular')return game.players>=400;
  if(filter==='New')return game.badge==='NEW'||game.createdByPlayer;
  return game.category===filter;
}
function renderGames(){
  const query=searchInput.value.trim().toLowerCase();
  const shown=games.filter(game=>matchesFilter(game,activeFilter)&&(!query||`${game.title} ${game.description} ${game.category} ${game.creator}`.toLowerCase().includes(query)));
  grid.innerHTML=shown.map(game=>{
    const cover=game.image
      ? `<img class="cover-image" src="${game.image}" alt="">`
      : `<div class="cover-art" style="--c1:${game.colors[0]};--c2:${game.colors[1]}"><span class="cover-glyph">${game.glyph||'✦'}</span>${game.createdByPlayer?`<span class="cover-word">${escapeHtml(game.title)}</span>`:''}</div>`;
    const badge=game.badge?`<span class="cover-live"><i></i>${escapeHtml(game.badge)}</span>`:'';
    return `<article class="game-card" tabindex="0" role="button" aria-label="Play ${escapeHtml(game.title)}" data-game-id="${escapeHtml(game.id)}"><div class="game-cover">${cover}${badge}</div><div class="card-title-row"><span class="card-title">${escapeHtml(game.title)}</span><span class="card-category">${escapeHtml(game.category)}</span></div><div class="card-meta"><span class="tiny-avatar">${escapeHtml(game.creator.slice(0,1).toUpperCase())}</span>${escapeHtml(game.creator)}<span class="meta-dot"></span><span>◉ ${formatPlayers(game.players)}</span></div></article>`;
  }).join('');
  emptyState.hidden=shown.length>0;
  grid.hidden=shown.length===0;
}
function escapeHtml(value){
  return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function formatPlayers(value){return value>=1000?`${(value/1000).toFixed(value>=10000?0:1)}k`:String(value)}
function setFilter(filter){
  activeFilter=filter;
  document.querySelectorAll('[data-filter]').forEach(button=>button.classList.toggle('active',button.classList.contains('nav-item')&&button.dataset.filter===filter));
  document.querySelector('#section-title').innerHTML=`${filter==='all'?'Recommended for you':filter==='Popular'?'Popular games':filter==='New'?'New & rising':`${escapeHtml(filter)} games`} <span class="heading-spark">✦</span>`;
  renderGames();
}
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>setFilter(button.dataset.filter)));
searchInput.addEventListener('input',renderGames);
document.querySelector('#see-all').addEventListener('click',()=>{searchInput.value='';setFilter('all')});
document.querySelectorAll('[data-open-create]').forEach(button=>button.addEventListener('click',()=>document.querySelector('#create-dialog').showModal()));
document.querySelectorAll('[data-open-studio]').forEach(button=>button.addEventListener('click',()=>{location.href='studio.html'}));
let authMode='login';
let currentUser=null;
let currentUserIsAdmin=false;
let adminSetupNeeded=false;
function openAuth(mode='login'){
  authMode=mode;
  const isSignup=mode==='signup';
  const isAdminSetup=mode==='admin-setup';
  document.querySelector('#auth-title').textContent=isAdminSetup?'Set up admin account':isSignup?'Create your account':'Log in';
  document.querySelector('#auth-intro').textContent=isAdminSetup?'Choose a password for the BloxRox administrator account.':isSignup?'Join in and find your next favorite game.':'Pick up right where you left off.';
  document.querySelector('#auth-username').value=isAdminSetup?'BloxRox':'';
  document.querySelector('#auth-username').readOnly=isAdminSetup;
  document.querySelector('#auth-password').autocomplete=isSignup||isAdminSetup?'new-password':'current-password';
  document.querySelector('#auth-submit').textContent=isAdminSetup?'Create admin account':isSignup?'Sign up':'Log in';
  document.querySelector('#auth-switch-prompt').textContent=isSignup?'Already have an account?':'New around here?';
  document.querySelector('#auth-switch').textContent=isSignup?'Log in':'Sign up';
  document.querySelector('.auth-switch').hidden=isAdminSetup;
  document.querySelector('#admin-setup-area').hidden=Boolean(currentUser)||isAdminSetup||isSignup;
  document.querySelector('#admin-setup-button').hidden=!adminSetupNeeded;
  document.querySelector('#admin-setup-message').textContent=adminSetupNeeded
    ?'First run? Set up the admin account:'
    :'Need to reset the admin password? Run python start_bloxrox.py --reset-admin-password in the terminal.';
  document.querySelector('#auth-error').textContent='';
  document.querySelector('#auth-dialog').showModal();
}
document.querySelectorAll('[data-auth-open]').forEach(button=>button.addEventListener('click',()=>openAuth(button.id==='signup-button'?'signup':'login')));
const demoProfiles={
  koalacorn:{name:'koalacorn',activity:'Cloudtop Quest',bio:'Collecting stars and finding new sky islands.',friends:128,followers:42,following:61,favorites:['Cloudtop Quest','Pocket Planet Pals'],badge:'Cloudtop Explorer'},
  MoonMallow:{name:'MoonMallow',activity:'Chill Café',bio:'Here for cozy games and kind people.',friends:86,followers:29,following:50,favorites:['Cloud Nine Café','Mosswood Hideaway'],badge:'Cozy Creator'},
  JellyBean:{name:'JellyBean',activity:'Obby Rush',bio:'One more checkpoint. I can do it!',friends:214,followers:77,following:103,favorites:['Tower of Tiny Troubles','Bounce House Blitz'],badge:'Obby Starter'},
  RoboRaccoon:{name:'RoboRaccoon',activity:'Sky Racers',bio:'Beep boop. Racing around the sky!',friends:94,followers:34,following:47,favorites:['Neon Drift District','Cloudtop Quest'],badge:'Fast Finisher'},
  starryskies:{name:'starryskies',activity:'Petal Garden',bio:'Making little places feel like home.',friends:162,followers:88,following:75,favorites:['Mosswood Hideaway','Cloud Nine Café'],badge:'Garden Friend'}
};
const profileDialog=document.querySelector('#profile-dialog');
function openProfile(username,isSelf=false){
  const profile=isSelf
    ?{name:currentUser||'Guest',activity:'Exploring BloxRox',bio:currentUser?`Welcome to ${currentUser}'s BloxRox profile!`:'Sign in to make your own player profile.',friends:0,followers:0,following:0,favorites:games.filter(game=>game.createdByPlayer).slice(0,2).map(game=>game.title),badge:currentUserIsAdmin?'BloxRox Administrator':'Welcome to BloxRox'}
    :demoProfiles[username];
  if(!profile)return;
  document.querySelector('#profile-username').textContent=profile.name;
  document.querySelector('#profile-handle').textContent=`@${profile.name}`;
  document.querySelector('#profile-avatar').textContent=profile.name.slice(0,1).toUpperCase();
  document.querySelector('#profile-avatar').style.setProperty('--profile-outfit',isSelf?avatarAppearance.outfit:'#536dfe');
  document.querySelector('.profile-banner-figure').style.setProperty('--profile-outfit',isSelf?avatarAppearance.outfit:'#536dfe');
  document.querySelector('#profile-friends').textContent=String(profile.friends);
  document.querySelector('#profile-followers').textContent=String(profile.followers);
  document.querySelector('#profile-following').textContent=String(profile.following);
  let bio=profile.bio;
  if(isSelf){
    try{bio=localStorage.getItem(profileBioStorageKey)||profile.bio}
    catch(error){console.error('Could not load the saved profile description.',error)}
  }
  document.querySelector('#profile-bio').textContent=bio;
  document.querySelector('#profile-admin-badge').hidden=!(isSelf&&currentUserIsAdmin);
  document.querySelector('#profile-edit-button').hidden=!isSelf||!currentUser;
  document.querySelector('#profile-avatar-button').hidden=!isSelf||!currentUser;
  const favorites=profile.favorites.length?profile.favorites:[profile.activity,'Explore BloxRox'];
  document.querySelector('#profile-wearing').innerHTML=`<article class="wearing-card"><span class="wearing-asset avatar-asset">☺</span><strong>Classic avatar</strong><small>Player look</small></article><article class="wearing-card"><span class="wearing-asset outfit-asset" style="--profile-outfit:${isSelf?avatarAppearance.outfit:'#536dfe'}">▦</span><strong>${isSelf?'Your outfit':'Colorful outfit'}</strong><small>Free</small></article><article class="wearing-card"><span class="wearing-asset face-asset">${escapeHtml(isSelf?avatarAppearance.face:profile.name==='JellyBean'?'happy':'smile')}</span><strong>Pixel face</strong><small>Free decal</small></article>`;
  document.querySelector('#profile-favorites').innerHTML=favorites.map((title,index)=>`<article class="wearing-card"><span class="favorite-cover favorite-${index%5}">${['☁️','✦'][index%2]}</span><strong>${escapeHtml(title)}</strong><small>Favorite game</small></article>`).join('');
  const badges=[profile.badge,...(isSelf&&currentUserIsAdmin?['BloxRox Admin']:[])];
  document.querySelector('#profile-badges').innerHTML=badges.map(badge=>`<span class="player-badge">✦ ${escapeHtml(badge)}</span>`).join('');
  profileDialog.showModal();
}
document.querySelectorAll('[data-profile]').forEach(button=>button.addEventListener('click',()=>openProfile(button.dataset.profile)));
document.querySelector('#account-profile').addEventListener('click',()=>{
  if(currentUser)openProfile(currentUser,true);
  else openAuth('login');
});
document.querySelector('#my-profile-nav').addEventListener('click',()=>{
  if(currentUser)openProfile(currentUser,true);
  else openAuth('login');
});
document.querySelector('#profile-avatar-button').addEventListener('click',()=>{
  profileDialog.close();
  avatarDraft={...avatarAppearance};
  document.querySelectorAll('[data-avatar-color]').forEach(button=>button.classList.toggle('selected',button.dataset.avatarColor===avatarDraft.outfit));
  document.querySelectorAll('[data-face]').forEach(button=>button.classList.toggle('selected',button.dataset.face===avatarDraft.face));
  document.querySelector('#avatar-error').textContent='';
  document.querySelector('#avatar-dialog').showModal();
});
document.querySelector('#profile-edit-button').addEventListener('click',()=>{
  const currentBio=document.querySelector('#profile-bio').textContent;
  const bio=window.prompt('Add a short profile description',currentBio);
  if(bio===null)return;
  try{
    localStorage.setItem(profileBioStorageKey,bio.trim().slice(0,160));
    document.querySelector('#profile-bio').textContent=bio.trim().slice(0,160)||'Welcome to my BloxRox profile!';
  }catch(error){
    console.error('Could not save the profile description.',error);
    document.querySelector('#profile-bio').textContent='Could not save your profile description in this browser.';
  }
});
document.querySelectorAll('[data-avatar-color]').forEach(button=>button.addEventListener('click',()=>{
  avatarDraft.outfit=button.dataset.avatarColor;
  document.querySelectorAll('[data-avatar-color]').forEach(item=>item.classList.toggle('selected',item===button));
}));
document.querySelectorAll('[data-face]').forEach(button=>button.addEventListener('click',()=>{
  avatarDraft.face=button.dataset.face;
  document.querySelectorAll('[data-face]').forEach(item=>item.classList.toggle('selected',item===button));
}));
document.querySelector('#avatar-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const submit=event.currentTarget.querySelector('[type="submit"]');
  submit.disabled=true;
  try{
    const response=await fetch('/api/avatar',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({avatar:avatarDraft})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Could not publish your avatar.');
    avatarAppearance={...data.avatar};
    localStorage.setItem(avatarStorageKey,JSON.stringify(avatarAppearance));
    document.querySelector('#avatar-dialog').close();
    openProfile(currentUser,true);
  }catch(error){
    console.error('Could not save the avatar appearance.',error);
    document.querySelector('#avatar-error').textContent=error instanceof TypeError
      ?'Could not reach BloxRox. Your avatar was not published.'
      :error.message;
  }finally{
    submit.disabled=false;
  }
});
document.querySelector('#auth-switch').addEventListener('click',()=>openAuth(authMode==='signup'?'login':'signup'));
document.querySelector('#admin-setup-button').addEventListener('click',()=>openAuth('admin-setup'));
function updateAccount(username,isAdmin=false,setupNeeded=false,publishedAvatar=null){
  currentUser=username;
  currentUserIsAdmin=Boolean(username&&isAdmin);
  adminSetupNeeded=Boolean(setupNeeded);
  if(currentUser&&publishedAvatar&&avatarColors.includes(publishedAvatar.outfit)&&avatarFaces.includes(publishedAvatar.face)){
    avatarAppearance={...publishedAvatar};
    avatarDraft={...avatarAppearance};
    try{localStorage.setItem(avatarStorageKey,JSON.stringify(avatarAppearance))}
    catch(error){console.error('Could not cache the published avatar in this browser.',error)}
  }
  const signedIn=Boolean(username);
  document.querySelector('#account-name').textContent=username||'Guest';
  document.querySelector('#account-avatar').textContent=signedIn?username.slice(0,1).toUpperCase():'G';
  document.querySelector('#account-avatar').style.setProperty('--profile-outfit',avatarAppearance.outfit);
  document.querySelector('#account-avatar').title=signedIn?`${username}'s account`:'Guest player';
  document.querySelector('#login-button').hidden=signedIn;
  document.querySelector('#signup-button').hidden=signedIn;
  document.querySelector('#logout-button').hidden=!signedIn;
  document.querySelector('#admin-nav').hidden=!currentUserIsAdmin;
  document.querySelector('#account-admin-badge').hidden=!currentUserIsAdmin;
  document.querySelector('#admin-setup-area').hidden=signedIn;
  document.querySelector('#admin-setup-message').textContent=adminSetupNeeded
    ?'First run? Set up the admin account:'
    :'Need to reset the admin password? Run python start_bloxrox.py --reset-admin-password in the terminal.';
  document.querySelector('#admin-setup-button').hidden=!adminSetupNeeded;
  document.querySelector('#logout-button').onclick=async()=>{
    try{
      const response=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!response.ok)throw new Error('Could not log out. Please try again.');
      const data=await response.json();
      updateAccount(null,false,data.adminSetupNeeded);
    }catch(error){showAuthError(error.message)}
  };
}
function showAuthError(message){
  document.querySelector('#auth-error').textContent=message;
  if(!document.querySelector('#auth-dialog').open)document.querySelector('#auth-dialog').showModal();
}
if(location.protocol==='http:'||location.protocol==='https:'){
  fetch('/api/me').then(response=>{
    if(!response.ok)throw new Error('Could not check your account session.');
    return response.json();
  }).then(data=>updateAccount(data.user,data.isAdmin,data.adminSetupNeeded,data.avatar)).catch(error=>console.error('BloxRox account check failed.',error));
}
document.querySelector('#auth-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const username=document.querySelector('#auth-username').value.trim();
  const password=document.querySelector('#auth-password').value;
  const errorLabel=document.querySelector('#auth-error');
  errorLabel.textContent='';
  if(!username||!password){errorLabel.textContent='Enter your username and password.';return}
  const submit=document.querySelector('#auth-submit');
  submit.disabled=true;
  try{
    const endpoint=authMode==='admin-setup'?'/api/admin/setup':`/api/${authMode}`;
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Could not sign in.');
    let publishedAvatar=null;
    if(data.user){
      const avatarResponse=await fetch('/api/avatar');
      const avatarData=await avatarResponse.json();
      if(!avatarResponse.ok)throw new Error(avatarData.error||'Could not load your published avatar.');
      publishedAvatar=avatarData.avatar;
    }
    updateAccount(data.user,data.isAdmin,data.adminSetupNeeded,publishedAvatar);
    event.currentTarget.reset();
    document.querySelector('#auth-dialog').close();
  }catch(error){
    errorLabel.textContent=error instanceof TypeError?'Could not reach BloxRox. Start it with start_bloxrox.py, then open the local site.':error.message;
  }finally{submit.disabled=false}
});
async function openAdminPanel(){
  if(!currentUserIsAdmin)return;
  const dialog=document.querySelector('#admin-dialog');
  if(!dialog.open)dialog.showModal();
  document.querySelector('#admin-error').textContent='';
  document.querySelector('#admin-user-count').textContent='…';
  document.querySelector('#admin-users').innerHTML='<p class="admin-loading">Loading accounts…</p>';
  renderAdminGames();
  try{
    const response=await fetch('/api/admin/users');
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Could not load admin data.');
    document.querySelector('#admin-user-count').textContent=String(data.users.length);
    document.querySelector('#admin-users').innerHTML=data.users.map(user=>
      `<div class="admin-row"><span class="tiny-avatar">${escapeHtml(user.username.slice(0,1).toUpperCase())}</span><div class="admin-user-copy"><strong>${escapeHtml(user.username)}</strong><small>${user.role==='admin'?'Administrator':'Member'} · joined ${new Date(user.createdAt*1000).toLocaleDateString()}</small></div>${user.role==='admin'?'':'<button class="admin-remove-user" type="button" data-user-id="'+Number(user.id)+'">Remove</button>'}</div>`
    ).join('')||'<p class="admin-loading">No accounts yet.</p>';
    renderAdminGames();
  }catch(error){
    document.querySelector('#admin-error').textContent=error instanceof TypeError?'Could not reach the local BloxRox server.':error.message;
  }
}
function renderAdminGames(){
  const localGames=games.filter(game=>game.createdByPlayer);
  document.querySelector('#admin-game-count').textContent=String(localGames.length);
  document.querySelector('#admin-games').innerHTML=localGames.map(game=>
    `<div class="admin-row"><span class="admin-game-icon">${escapeHtml(game.glyph||'✦')}</span><div class="admin-user-copy"><strong>${escapeHtml(game.title)}</strong><small>${escapeHtml(game.category)} · built by ${escapeHtml(game.creator)}</small></div><button class="admin-edit-game" type="button" data-game-id="${escapeHtml(game.id)}">Edit</button><button class="admin-remove-game" type="button" data-game-id="${escapeHtml(game.id)}">Delete</button></div>`
  ).join('')||'<p class="admin-loading">No player builds saved in this browser.</p>';
}
document.querySelector('#admin-users').addEventListener('click',async event=>{
  const button=event.target.closest('[data-user-id]');
  if(!button||!window.confirm('Remove this account and end its sessions?'))return;
  try{
    const response=await fetch(`/api/admin/users/${button.dataset.userId}`,{method:'DELETE'});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Could not remove this account.');
    await openAdminPanel();
  }catch(error){document.querySelector('#admin-error').textContent=error.message}
});
document.querySelector('#admin-games').addEventListener('click',event=>{
  const editButton=event.target.closest('[data-game-id].admin-edit-game');
  if(editButton){
    document.querySelector('#admin-dialog').close();
    openWorld(editButton.dataset.gameId,'build');
    return;
  }
  const deleteButton=event.target.closest('[data-game-id].admin-remove-game');
  if(!deleteButton||!window.confirm('Delete this local game build?'))return;
  const gameIndex=games.findIndex(game=>game.id===deleteButton.dataset.gameId&&game.createdByPlayer);
  if(gameIndex<0)return;
  const [removed]=games.splice(gameIndex,1);
  try{saveGames();renderGames();renderAdminGames()}
  catch(error){games.splice(gameIndex,0,removed);document.querySelector('#admin-error').textContent=error.message}
});
document.querySelectorAll('[data-close-dialog]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()}));
document.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();searchInput.focus()}});
grid.addEventListener('click',event=>{const card=event.target.closest('.game-card');if(card)launchGame(card.dataset.gameId)});
grid.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('.game-card')){event.preventDefault();launchGame(event.target.dataset.gameId)}});

const imageInput=document.querySelector('#game-image');
let selectedImage='';
imageInput.addEventListener('change',()=>{
  const file=imageInput.files[0];
  document.querySelector('#form-error').textContent='';
  if(!file){selectedImage='';return}
  if(!['image/png','image/jpeg','image/gif','image/webp'].includes(file.type)){imageInput.value='';document.querySelector('#form-error').textContent='Choose a PNG, JPG, GIF, or WebP image.';return}
  if(file.size>3*1024*1024){imageInput.value='';document.querySelector('#form-error').textContent='That image is over 3 MB. Choose a smaller file.';return}
  const reader=new FileReader();
  reader.addEventListener('load',()=>{
    selectedImage=String(reader.result);
    const preview=document.querySelector('#image-preview');
    preview.src=selectedImage;preview.hidden=false;
    document.querySelector('#upload-label').hidden=true;
    document.querySelector('.upload-icon').hidden=true;
  });
  reader.addEventListener('error',()=>{document.querySelector('#form-error').textContent='Could not read that image. Please try another.'});
  reader.readAsDataURL(file);
});

document.querySelector('#create-form').addEventListener('submit',event=>{
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const game={id:`player-${Date.now()}`,title:form.get('title').trim(),description:form.get('description').trim(),category:form.get('category'),players:1,creator:currentUser||'you',glyph:'✦',colors:['#614b9c','#c17db4'],badge:'NEW',createdByPlayer:true,world:[]};
  if(selectedImage)game.image=selectedImage;
  games.unshift(game);
  try{saveGames()}catch(error){games.shift();document.querySelector('#form-error').textContent=error.message;return}
  event.currentTarget.reset();selectedImage='';
  document.querySelector('#image-preview').hidden=true;document.querySelector('#upload-label').hidden=false;document.querySelector('.upload-icon').hidden=false;document.querySelector('#form-error').textContent='';
  document.querySelector('#create-dialog').close();
  searchInput.value='';setFilter('all');
  document.querySelector('#discover').scrollIntoView({behavior:'smooth'});
  openWorld(game.id,'build');
});

const WORLD_SIZE=8;
const TILE_WIDTH=48;
const TILE_HEIGHT=25;
const BLOCK_HEIGHT=23;
const worldCanvas=document.querySelector('#world-canvas');
const worldContext=worldCanvas.getContext('2d');
const worldDialog=document.querySelector('#world-dialog');
let worldGame=null;
let worldMode='play';
let worldBlocks=[];
let worldRotation=0;
let worldPlayer={x:3.5,y:3.5};
let activeBlockColor='#f2bc64';
let removeBlocks=false;

function demoWorld(game){
  const blocks=[];
  const palette=game.colors||['#638be6','#55b88a'];
  for(let x=1;x<7;x++){
    blocks.push({x,y:3,z:1,color:palette[(x+game.id.length)%palette.length]});
  }
  for(let x=4;x<7;x++){
    for(let y=4;y<7;y++)blocks.push({x,y,z:1,color:palette[(x+y)%palette.length]});
  }
  for(let z=2;z<=4;z++)blocks.push({x:5,y:3,z,color:palette[0]});
  for(let z=2;z<=3;z++)blocks.push({x:2,y:5,z,color:palette[1]});
  return blocks;
}
function openWorld(id,mode){
  const game=games.find(item=>item.id===id);
  if(!game)return;
  const page=mode==='build'?'studio.html':'game.html';
  location.href=`${page}?id=${encodeURIComponent(game.id)}`;
}
function launchGame(id){openWorld(id,'play')}
document.querySelector('#world-edit-button').addEventListener('click',()=>{
  if(!worldGame)return;
  worldDialog.close();
  openWorld(worldGame.id,'build');
});
function rotatedPoint(x,y){
  if(worldRotation===1)return {x:WORLD_SIZE-1-y,y:x};
  if(worldRotation===2)return {x:WORLD_SIZE-1-x,y:WORLD_SIZE-1-y};
  if(worldRotation===3)return {x:y,y:WORLD_SIZE-1-x};
  return {x,y};
}
function projectWorld(x,y,z=0,width=worldCanvas.clientWidth,height=worldCanvas.clientHeight){
  const point=rotatedPoint(x,y);
  return {
    x:width/2+(point.x-point.y)*TILE_WIDTH/2,
    y:height*0.39+(point.x+point.y)*TILE_HEIGHT/2-z
  };
}
function shadeColor(color,amount){
  const value=parseInt(color.slice(1),16);
  const red=Math.max(0,Math.min(255,(value>>16)+amount));
  const green=Math.max(0,Math.min(255,((value>>8)&255)+amount));
  const blue=Math.max(0,Math.min(255,(value&255)+amount));
  return `rgb(${red},${green},${blue})`;
}
function polygon(points,fill,stroke='#26334a'){
  worldContext.beginPath();
  worldContext.moveTo(points[0].x,points[0].y);
  points.slice(1).forEach(point=>worldContext.lineTo(point.x,point.y));
  worldContext.closePath();
  worldContext.fillStyle=fill;
  worldContext.fill();
  worldContext.strokeStyle=stroke;
  worldContext.lineWidth=1;
  worldContext.stroke();
}
function drawBlock(block){
  const center=projectWorld(block.x,block.y,block.z*BLOCK_HEIGHT);
  const top={x:center.x,y:center.y-TILE_HEIGHT/2};
  const left={x:center.x-TILE_WIDTH/2,y:center.y};
  const right={x:center.x+TILE_WIDTH/2,y:center.y};
  const bottom={x:center.x,y:center.y+TILE_HEIGHT/2};
  const depth=BLOCK_HEIGHT;
  polygon([left,bottom,{x:bottom.x,y:bottom.y+depth},{x:left.x,y:left.y+depth}],shadeColor(block.color,-45));
  polygon([bottom,right,{x:right.x,y:right.y+depth},{x:bottom.x,y:bottom.y+depth}],shadeColor(block.color,-72));
  polygon([top,right,bottom,left],shadeColor(block.color,20));
}
function drawAvatar(){
  drawBlock({x:worldPlayer.x,y:worldPlayer.y,z:1,color:'#8b70ed'});
  const head=projectWorld(worldPlayer.x,worldPlayer.y,BLOCK_HEIGHT*2);
  worldContext.beginPath();
  worldContext.ellipse(head.x,head.y-4,9,11,0,0,Math.PI*2);
  worldContext.fillStyle='#ffcb9c';
  worldContext.fill();
  worldContext.strokeStyle='#6d4e9e';
  worldContext.stroke();
  worldContext.fillStyle='#39314c';
  worldContext.fillRect(head.x-4,head.y-5,2,2);
  worldContext.fillRect(head.x+2,head.y-5,2,2);
}
function drawWorld(){
  if(!worldContext||!worldDialog.open)return;
  const width=worldCanvas.clientWidth;
  const height=worldCanvas.clientHeight;
  if(!width||!height)return;
  worldContext.clearRect(0,0,width,height);
  const background=worldContext.createLinearGradient(0,0,0,height);
  background.addColorStop(0,'#dff2ff');
  background.addColorStop(1,'#f2f7fb');
  worldContext.fillStyle=background;
  worldContext.fillRect(0,0,width,height);
  for(let x=0;x<WORLD_SIZE;x++){
    for(let y=0;y<WORLD_SIZE;y++){
      const center=projectWorld(x,y);
      polygon([
        {x:center.x,y:center.y-TILE_HEIGHT/2},
        {x:center.x+TILE_WIDTH/2,y:center.y},
        {x:center.x,y:center.y+TILE_HEIGHT/2},
        {x:center.x-TILE_WIDTH/2,y:center.y}
      ],(x+y)%2?'#bce3d0':'#c8ead8','#9bcdb9');
    }
  }
  const ordered=[...worldBlocks].sort((a,b)=>{
    const ap=rotatedPoint(a.x,a.y),bp=rotatedPoint(b.x,b.y);
    return ap.x+ap.y+a.z-bp.x-bp.y-b.z;
  });
  ordered.forEach(drawBlock);
  if(worldMode==='play')drawAvatar();
  worldContext.fillStyle='#50627a';
  worldContext.font='11px Arial, sans-serif';
  worldContext.fillText(worldMode==='build'?'BUILD YOUR WORLD':'EXPLORE THE BUILD',14,22);
}
function resizeWorldCanvas(){
  const bounds=worldCanvas.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  const ratio=window.devicePixelRatio||1;
  const width=Math.round(bounds.width*ratio),height=Math.round(bounds.height*ratio);
  if(worldCanvas.width!==width||worldCanvas.height!==height){
    worldCanvas.width=width;
    worldCanvas.height=height;
  }
  worldContext.setTransform(ratio,0,0,ratio,0,0);
  drawWorld();
}
function persistWorld(){
  if(!worldGame||!worldGame.createdByPlayer)return false;
  const previous=worldGame.world;
  worldGame.world=worldBlocks.map(block=>({...block}));
  try{
    saveGames();
    document.querySelector('#world-status').textContent='Build saved on this browser';
    renderGames();
    return true;
  }catch(error){
    worldGame.world=previous;
    document.querySelector('#world-error').textContent=error.message;
    document.querySelector('#world-error').hidden=false;
    return false;
  }
}
worldCanvas.addEventListener('click',event=>{
  if(worldMode!=='build'||!worldGame)return;
  const rect=worldCanvas.getBoundingClientRect();
  const px=event.clientX-rect.left,py=event.clientY-rect.top;
  const dx=(px-worldCanvas.clientWidth/2)/(TILE_WIDTH/2);
  const dy=(py-worldCanvas.clientHeight*0.39)/(TILE_HEIGHT/2);
  const rotatedX=Math.round((dx+dy)/2),rotatedY=Math.round((dy-dx)/2);
  let x=rotatedX,y=rotatedY;
  if(worldRotation===1){x=rotatedY;y=WORLD_SIZE-1-rotatedX}
  if(worldRotation===2){x=WORLD_SIZE-1-rotatedX;y=WORLD_SIZE-1-rotatedY}
  if(worldRotation===3){x=WORLD_SIZE-1-rotatedY;y=rotatedX}
  if(x<0||x>=WORLD_SIZE||y<0||y>=WORLD_SIZE)return;
  const stack=worldBlocks.filter(block=>block.x===x&&block.y===y);
  if(removeBlocks){
    if(!stack.length)return;
    const highest=stack.reduce((top,block)=>block.z>top.z?block:top);
    worldBlocks.splice(worldBlocks.indexOf(highest),1);
  }else{
    const level=stack.reduce((height,block)=>Math.max(height,block.z),0)+1;
    if(level>8){
      document.querySelector('#world-status').textContent='That stack is at the height limit.';
      return;
    }
    worldBlocks.push({x,y,z:level,color:activeBlockColor});
  }
  document.querySelector('#world-error').hidden=true;
  persistWorld();
  drawWorld();
});
document.querySelectorAll('[data-world-color]').forEach(button=>button.addEventListener('click',()=>{
  activeBlockColor=button.dataset.worldColor;
  document.querySelectorAll('[data-world-color]').forEach(item=>item.classList.toggle('selected',item===button));
}));
document.querySelector('#world-remove-button').addEventListener('click',event=>{
  removeBlocks=!removeBlocks;
  event.currentTarget.classList.toggle('remove-active',removeBlocks);
  event.currentTarget.textContent=removeBlocks?'✕ Remove mode on':'⌫ Remove block';
  document.querySelector('#world-status').textContent=removeBlocks?'Click a block to remove it':'Click a tile to build';
});
document.querySelector('#world-view-rotate').addEventListener('click',()=>{
  worldRotation=(worldRotation+1)%4;
  drawWorld();
});
document.querySelector('#world-save-button').addEventListener('click',()=>persistWorld());
window.addEventListener('resize',resizeWorldCanvas);
document.addEventListener('keydown',event=>{
  if(!worldDialog.open||worldMode!=='play'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','a','d','w','s'].includes(event.key))return;
  if(event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement)return;
  event.preventDefault();
  if(event.key==='ArrowLeft'||event.key==='a')worldPlayer.x=Math.max(0,worldPlayer.x-0.4);
  if(event.key==='ArrowRight'||event.key==='d')worldPlayer.x=Math.min(WORLD_SIZE-1,worldPlayer.x+0.4);
  if(event.key==='ArrowUp'||event.key==='w')worldPlayer.y=Math.max(0,worldPlayer.y-0.4);
  if(event.key==='ArrowDown'||event.key==='s')worldPlayer.y=Math.min(WORLD_SIZE-1,worldPlayer.y+0.4);
  drawWorld();
});
document.querySelectorAll('[data-open-admin]').forEach(button=>button.addEventListener('click',openAdminPanel));
renderGames();
renderGames();
