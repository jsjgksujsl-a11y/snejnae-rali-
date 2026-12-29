(() => {
  'use strict';
  const SUPABASE_URL = 'https://aszlbllerloidshexkjx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_ZNs3pMZNwbysB7nMFjxTJg_-_gQjPri';
  const $ = id => document.getElementById(id);
  const status = text => { const el = $('lobbyStatus'); if (el) el.textContent = text; };
  const supabase = window.createSnowRallySupabase(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  let sessionUser = null, profile = null, room = null, channel = null;
  let multiMode = false, isHost = false, roomPlayers = [], lastBroadcast = 0;
  let botRivals = null, raceStartedAt = 0;
  const remoteCars = new Map(), remoteStates = new Map();

  const originalStart = start, originalUpdate = update, originalDraw = draw, originalEnd = end;

  async function ensureSession() {
    let { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session) {
      const result = await supabase.auth.signInAnonymously();
      if (result.error) throw result.error;
      session = result.data.session;
    }
    sessionUser = session.user;
    return sessionUser;
  }

  async function saveNickname() {
    const nickname = $('nickInput').value.trim();
    if (!/^[\p{L}\p{N}_ -]{2,16}$/u.test(nickname))
      throw new Error('Ник: 2–16 символов, буквы, цифры, пробел, _ или -');
    await ensureSession();
    const { data: existing, error: readError } = await supabase.from('profiles')
      .select('id,nickname,car_color').eq('id', sessionUser.id).maybeSingle();
    if (readError) throw readError;
    if (existing) {
      if (existing.nickname.toLocaleLowerCase() !== nickname.toLocaleLowerCase())
        throw new Error('Этот аккаунт уже закрепил ник «' + existing.nickname + '». Изменить его нельзя.');
      profile = existing;
      return profile;
    }
    const { data, error } = await supabase.from('profiles')
      .insert({ id: sessionUser.id, nickname }).select('id,nickname,car_color').single();
    if (error) {
      if (error.code === '23505') throw new Error('Этот ник уже занят. Придумай другой.');
      throw error;
    }
    profile = data;
    return profile;
  }

  async function refreshPlayers() {
    if (!room) return;
    const { data, error } = await supabase.from('room_players')
      .select('user_id,seat,profiles(nickname,car_color)')
      .eq('room_id', room.id).is('left_at', null).order('seat');
    if (error) throw error;
    roomPlayers = (data || []).map(row => ({
      id: row.user_id, seat: row.seat,
      nickname: row.profiles.nickname, car_color: row.profiles.car_color
    }));
    showPlayers();
  }

  function showPlayers() {
    let box = $('roomPlayers');
    if (!box) {
      box = document.createElement('div');
      box.id = 'roomPlayers';
      box.style.cssText = 'display:flex;flex-direction:column;gap:5px;width:100%;text-align:left;font-size:14px';
      $('lobby').insertBefore(box, $('lobbyStatus'));
    }
    box.replaceChildren();
    const heading = document.createElement('b');
    heading.textContent = 'Гонщики (' + roomPlayers.length + '/5)';
    box.append(heading);
    for (const p of roomPlayers) {
      const line = document.createElement('div');
      line.style.cssText = 'display:flex;align-items:center;gap:8px;padding:5px 8px;background:#152b45;border-radius:8px';
      const dot = document.createElement('span');
      dot.style.cssText = 'width:11px;height:11px;border-radius:50%;background:#' +
        Number(p.car_color || 15844367).toString(16).padStart(6,'0') + ';display:inline-block';
      const name = document.createElement('span');
      name.textContent = p.nickname + (p.id === sessionUser?.id ? ' (ты)' : '');
      line.append(dot, name);
      if (p.id === room?.host_user_id) {
        const host = document.createElement('small');
        host.textContent = 'Хост'; host.style.marginLeft = 'auto'; line.append(host);
      }
      box.append(line);
    }
    let startBtn = $('hostStart');
    if (!startBtn) {
      startBtn = document.createElement('button');
      startBtn.id = 'hostStart'; startBtn.className = 'modebtn';
      startBtn.textContent = '🏁 Начать гонку';
      startBtn.onclick = startOnlineRace;
      $('lobby').insertBefore(startBtn, $('backMenu'));
    }
    startBtn.style.display = isHost ? 'block' : 'none';
  }

  function removeChannel() {
    if (channel) supabase.removeChannel(channel).catch(() => {});
    channel = null;
  }

  async function connectRoom(roomId, roomCode, hostId) {
    room = { id: roomId, code: roomCode, host_user_id: hostId };
    isHost = hostId === sessionUser.id;
    status('Комната ' + roomCode + '. Подключаем игроков…');
    await refreshPlayers();
    removeChannel();
    channel = supabase.channel('room:' + roomId, {
      config: { private: true, presence: { key: sessionUser.id }, broadcast: { self: false } }
    });
    channel.on('presence', { event: 'sync' }, () => refreshPlayers().catch(e => status(e.message)));
    channel.on('broadcast', { event: 'player_state' }, ({ payload }) => {
      if (!payload || payload.id === sessionUser.id) return;
      remoteStates.set(payload.id, { ...payload, receivedAt: performance.now() });
      ensureRemoteCar(payload);
    });
    channel.on('broadcast', { event: 'race_start' }, ({ payload }) => {
      raceStartedAt = payload?.startedAt || Date.now();
      if (!multiMode) beginOnlineRace();
    });
    channel.on('broadcast', { event: 'race_finish' }, ({ payload }) => {
      status((payload?.nickname || 'Игрок') + ' финишировал.');
    });
    const result = await new Promise(resolve => {
      channel.subscribe(async state => {
        if (state === 'SUBSCRIBED') {
          await channel.track({
            user_id: sessionUser.id, nickname: profile.nickname,
            car_color: profile.car_color, online_at: new Date().toISOString()
          });
          resolve('SUBSCRIBED');
        } else if (['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(state)) resolve(state);
      });
    });
    if (result !== 'SUBSCRIBED')
      throw new Error('Не удалось подключиться к комнате: ' + result +
        '. Проверь приватные каналы в настройках Realtime Supabase.');
    await refreshPlayers();
    $('roomCodeValue').textContent = roomCode;
    $('roomCodePanel').style.display = 'block';
    $('createRoom').textContent = 'Создать новую комнату';
    status('Комната создана. Отправь код другу!');
  }

  async function createRoom() {
    try {
      $('createRoom').disabled = true;
      profile = await saveNickname();
      const { data, error } = await supabase.rpc('create_room');
      if (error) throw error;
      const created = Array.isArray(data) ? data[0] : data;
      await connectRoom(created.room_id, created.room_code, sessionUser.id);
    } catch (e) { status(e.message || 'Не удалось создать комнату.'); }
    finally { $('createRoom').disabled = false; }
  }

  async function joinRoom() {
    try {
      $('joinRoom').disabled = true;
      profile = await saveNickname();
      const code = $('roomCode').value.trim().toUpperCase();
      if (!/^\\d{6}$/.test(code)) throw new Error('Введи шестизначный код комнаты.');
      const { data: roomId, error } = await supabase.rpc('join_room', { p_code: code });
      if (error) throw error;
      const { data: roomData, error: roomError } = await supabase.from('rooms')
        .select('id,code,host_user_id').eq('id', roomId).single();
      if (roomError) throw roomError;
      await connectRoom(roomData.id, roomData.code, roomData.host_user_id);
    } catch (e) { status(e.message || 'Не удалось войти в комнату.'); }
    finally { $('joinRoom').disabled = false; }
  }

  async function startOnlineRace() {
    try {
      if (!isHost || !room || room.status === 'racing') return;
      const { error } = await supabase.rpc('set_room_status', {
        p_room_id: room.id, p_status: 'racing'
      });
      if (error) throw error;
      room.status = 'racing';
      await channel.send({
        type: 'broadcast', event: 'race_start', payload: { startedAt: Date.now() }
      });
      beginOnlineRace();
    } catch (e) { status(e.message || 'Не удалось начать гонку.'); }
  }

  function beginOnlineRace() {
    if (!room || multiMode) return;
    multiMode = true;
    botRivals = [...rivals];
    rivals.splice(0, rivals.length);
    originalStart();
    const me = roomPlayers.find(p => p.id === sessionUser.id);
    x = ((me?.seat || 3) - 3) * 2;
    $('lobby').style.display = 'none';
    $('roomCodePanel').style.display = 'block';
    $('roomCodeValue').textContent = room.code;
    $('modebox').style.display = 'none';
    $('panel').style.display = 'none';
    $('hostStart')?.setAttribute('disabled', 'disabled');
    status('Гонка началась!');
  }

  function ensureRemoteCar(state) {
    if (remoteCars.has(state.id)) return;
    const mesh = makeCar(Number(state.color || 0xe0a800), 'R');
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const label = String(state.nickname || 'Гонщик').slice(0, 16);
    ctx.font = 'bold 64px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(8,20,40,.92)'; ctx.strokeText(label, 256, 64, 480);
    ctx.fillStyle = '#fff'; ctx.fillText(label, 256, 64, 480);
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const tag = new THREE.Sprite(material);
    tag.position.set(0, 4.7, 0); tag.scale.set(5.6, 1.4, 1);
    mesh.add(tag);
    remoteCars.set(state.id, mesh);
  }

  function updateRemoteCars() {
    const now = performance.now();
    for (const [id, state] of remoteStates) {
      if (now - state.receivedAt > 5000) {
        const mesh = remoteCars.get(id);
        if (mesh) { scene.remove(mesh); remoteCars.delete(id); }
        remoteStates.delete(id);
        continue;
      }
      const mesh = remoteCars.get(id);
      if (!mesh) continue;
      const target = at(Number(state.s || 0), Number(state.x || 0));
      mesh.position.x += (target.x - mesh.position.x) * .35;
      mesh.position.y += (target.y - mesh.position.y) * .35;
      mesh.position.z += (target.z - mesh.position.z) * .35;
      mesh.rotation.y += (-(target.h || 0) - mesh.rotation.y) * .35;
    }
  }

  update = function(dt) {
    originalUpdate(dt);
    if (!multiMode || !channel || channel.state !== 'joined') return;
    const now = performance.now();
    if (now - lastBroadcast < 90) return;
    lastBroadcast = now;
    channel.send({
      type: 'broadcast', event: 'player_state',
      payload: {
        id: sessionUser.id, nickname: profile.nickname, color: profile.car_color,
        s, x, speed, steer, finished: s >= LEN
      }
    }).catch(() => {});
  };

  draw = function(dt) {
    originalDraw(dt);
    if (multiMode) updateRemoteCars();
  };

  end = function(win) {
    originalEnd(win);
    if (multiMode) {
      if (channel) channel.send({
        type: 'broadcast', event: 'race_finish', payload: { nickname: profile.nickname }
      }).catch(() => {});
      if (isHost && room) {
        supabase.rpc('set_room_status', { p_room_id: room.id, p_status: 'finished' })
          .catch(() => {});
        room.status = 'finished';
      }
      $('modebox').style.display = 'flex';
      $('lobby').style.display = 'flex';
      $('panel').style.display = 'none';
      $('hostStart')?.setAttribute('disabled', 'disabled');
      status(win ? 'Финиш! Выйди из комнаты, чтобы создать новую.' :
        'Время вышло. Выйди из комнаты, чтобы создать новую.');
    }
  };

  async function leaveRoom() {
    try {
      if (room && sessionUser) await supabase.rpc('leave_room', { p_room_id: room.id });
    } catch (_) {}
    removeChannel();
    room = null; isHost = false; roomPlayers = []; remoteStates.clear();
    for (const mesh of remoteCars.values()) scene.remove(mesh);
    remoteCars.clear();
    if (botRivals) { rivals.push(...botRivals); botRivals = null; }
    multiMode = false;
    if ($('hostStart')) $('hostStart').removeAttribute('disabled');
    $('lobby').style.display = 'none';
    $('roomCodePanel').style.display = 'none';
    $('createRoom').textContent = '＋ Создать комнату';
    $('soloBtn').style.display = ''; $('multiBtn').style.display = '';
    $('nickbox').style.display = 'flex'; $('nickStatus').style.display = '';
    $('modebox').style.display = 'flex'; $('panel').style.display = 'none';
    status('Комната закрыта.');
  }

  $('createRoom').onclick = createRoom;
  $('joinRoom').onclick = joinRoom;
  $('copyRoomCode').onclick = async () => {
    const code = $('roomCodeValue').textContent;
    try {
      await navigator.clipboard.writeText(code);
      status('Код ' + code + ' скопирован. Отправь его другу.');
    } catch (_) {
      const field = document.createElement('textarea');
      field.value = code; document.body.appendChild(field);
      field.select();
      try { document.execCommand('copy'); status('Код ' + code + ' скопирован.'); }
      catch (_) { status('Не удалось скопировать. Код: ' + code); }
      field.remove();
    }
  };
  $('backMenu').onclick = leaveRoom;
  $('multiBtn').addEventListener('click', () => {
    status('Введи ник и создай комнату или введи код друга.');
    $('nickbox').style.display = 'flex'; $('nickStatus').style.display = '';
  });

  (async () => {
    try {
      await ensureSession();
      const { data, error } = await supabase.from('profiles')
        .select('nickname').eq('id', sessionUser.id).maybeSingle();
      if (error) throw error;
      if (data) {
        $('nickInput').value = data.nickname;
        $('nickInput').disabled = true;
        $('nickStatus').textContent = 'Ник закреплён за этим аккаунтом.';
      }
      status('Онлайн готов. Введи ник и создай комнату.');
    } catch (e) {
      status('Онлайн пока недоступен: ' + (e.message || 'ошибка подключения'));
    }
  })();
})();
