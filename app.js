(() => {
  'use strict';
  const E = globalThis.CourseEngine;
  const $ = selector => document.querySelector(selector);
  const modal = $('#modal');
  const storageKey = 'kebiao.schedule.v1';
  const labels = ['','週一','週二','週三','週四','週五','週六','週日'];
  const frequencies = { all:'每週', odd:'單週', even:'雙週' };
  const colors = {
    purple: ['紫色','#8063de','#eee9ff','#5136ad'],
    blue:   ['藍色','#568ae7','#e6efff','#285bb6'],
    teal:   ['綠色','#31ae90','#dff6ed','#117254'],
    orange: ['橘色','#ef9951','#fff0df','#9b4f14'],
    rose:   ['粉色','#df739d','#fce7f0','#a53362'],
    cyan:   ['青色','#3caec3','#dff5fb','#14697f'],
    gold:   ['黃色','#d9ac37','#fff5ce','#8b630a']
  };
  const paths = {
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4.4 2.65Q12 12.45 12 14 M12 17h.01',
    more:'M5 12h.01M12 12h.01M19 12h.01',
    save:'M4 4h16v12H4z M2 20h20 M9 10l2 2 4-4',
    sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5v4a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1 M13 15v4a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
    calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18',
    check:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M7.5 12l3 3 6-6',
    tick:'M5 12l4 4L19 6',
    alert:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 7v6 M12 17h.01',
    x:'M6 6l12 12M6 18 18 6', left:'M15 6l-6 6 6 6', right:'M9 6l6 6-6 6',down:'M6 9l6 6 6-6',
    plus:'M12 5v14M5 12h14', clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
    edit:'M15 5l4 4m-2-6a2.83 2.83 0 0 1 4 4L8 20l-5 1 1-5Z',
    pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    upload:'M12 15V3M7 8l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
    book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14'
  };
  const icon = key => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}" ${key==='more'?'style="stroke-width:3.6"':''}/></svg>`;
  document.querySelectorAll('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));
  const esc = text => String(text).replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[ch]);
  const paint = key => {
    const [,accent,fill,fg] = colors[key];
    return `--accent:${accent};--fill:${fill};--fg:${fg}`;
  };
  const pad = n => String(n).padStart(2,'0');
  const minutes = value => Number(value.slice(0,2))*60 + Number(value.slice(3));
  const dateLabel = d => `${+d.slice(5,7)}/${+d.slice(8)}`;
  const range = c => `${c.start} – ${c.end}`;
  const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
  const sample = () => ({
    start:'2026-09-07', end:'2027-01-10', excluded:[],
    courses:[
      ['作業研究','管理館 301',1,'09:00','10:50','all','purple'],
      ['行銷管理','商學館 205',1,'14:00','15:50','all','orange'],
      ['程式設計','資訊館 402',2,'10:00','11:50','all','teal'],
      ['統計學','管理館 203',3,'08:00','09:50','all','blue'],
      ['專題討論','研討室 B',3,'13:00','14:50','odd','rose'],
      ['商用英文','語言中心 201',4,'11:00','12:50','all','cyan'],
      ['體育','綜合體育館',5,'09:00','10:50','even','orange'],
      ['生產管理','管理館 502',5,'14:00','15:50','all','purple']
    ].map(([name,room,day,start,end,frequency,color]) =>
      ({id:newId(),name,room,day,start,end,frequency,color,excluded:[],demo:true}))
  });

  // Keep only validated fields when restoring a local backup.
  const validTerm = (start,end) => E.validDate(start) && E.validDate(end) &&
    start >= '1980-01-01' && end <= '9998-12-31' && start <= end && E.weekOf(start,end) <= 54;
  function restore(raw) {
    const data = JSON.parse(raw);
    const fail = () => { throw Error('無法讀取這份備份，請確認檔案格式、課程及學期日期。'); };
    if (!data || !validTerm(data.start,data.end) || !Array.isArray(data.courses) || data.courses.length>100) fail();
    const dates = list => {
      if (!Array.isArray(list) || list.length>378 || list.some(d => !E.validDate(d) || d<data.start || d>data.end)) fail();
      return Array.from(new Set(list)).sort();
    };
    const ids = new Set();
    const courses = data.courses.map(c => {
      const time = t => typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
      if (!c || typeof c.id!=='string' || !/^[\w-]{1,96}$/.test(c.id) || ids.has(c.id) ||
          typeof c.name!=='string' || !c.name.trim() || c.name.length>100 ||
          typeof c.room!=='string' || c.room.length>100 || !Number.isInteger(c.day) || c.day<1 || c.day>7 ||
          !time(c.start) || !time(c.end) || c.end<=c.start ||
          typeof c.color!=='string' || !Object.hasOwn(colors,c.color) ||
          typeof c.frequency!=='string' || !Object.hasOwn(frequencies,c.frequency)) fail();
      ids.add(c.id);
      const {id,name,room,day,start,end,color,frequency} = c;
      return {id,name,room,day,start,end,color,frequency,excluded:dates(c.excluded),demo:c.demo===true};
    });
    return {start:data.start,end:data.end,courses,excluded:dates(data.excluded)};
  }

  let state, stored = true, firstLoadWarning = '';
  try {
    const saved = localStorage.getItem(storageKey);
    state = saved ? restore(saved) : sample();
  } catch {
    state = sample();
    stored = false;
    firstLoadWarning = '無法讀取本機課表，目前顯示範例。請用「資料管理」備份修改。';
  }
  let week = 0, weekends = false, meetings, pairs, total, toastTimer;
  const termWeeks = () => E.weekOf(state.start,state.end);
  const find = id => state.courses.find(c => c.id===id);
  const dateFor = day => E.addDays(state.start,(week-1)*7 + day - E.weekday(state.start));
  const hasSamples = () => state.courses.some(c => c.demo);
  const ordered = () => [...state.courses].sort((a,b) => a.day-b.day || minutes(a.start)-minutes(b.start));
  function notify(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.hidden=true,3600);
  }
  function commit(message) {
    try {
      localStorage.setItem(storageKey,JSON.stringify(state));
      stored = true;
    } catch { stored=false; }
    modal.close();
    render();
    notify(stored ? message : '本機儲存不可用，請在關閉前下載 JSON 備份。');
  }
  function render() {
    meetings = new Map(state.courses.map(c => [c.id,E.courseDates(state,c)]));
    total = [...meetings.values()].reduce((n,ds)=>n+ds.length,0);
    pairs = E.conflicts(state);
    if (week>termWeeks()) week=0;
    const forced = state.courses.some(c => c.day>5);
    $('#weekend').checked = weekends || forced;
    $('#weekend').disabled = forced;
    $('#weekend').parentElement.title = forced ? '課表有週末課程，已自動顯示。' : '';
    $('#week').innerHTML = '<option value="0">全部週次</option>' +
      Array.from({length:termWeeks()},(_,i) => `<option value="${i+1}">第 ${i+1} 週</option>`).join('');
    $('#week').value=week;
    $('#prev').disabled=week===0;
    $('#next').disabled=week===termWeeks();
    $('#storage').classList.toggle('warn',!stored);
    $('#storage').innerHTML = stored ? icon('save')+'僅存於此瀏覽器' : icon('alert')+'尚未儲存';
    $('#term').innerHTML = icon('calendar')+range(state).replaceAll('-','/')+`<span class="sep"></span>共 ${termWeeks()} 週`;
    $('#demo').hidden = !hasSamples();
    $('#count').textContent=state.courses.length;
    $('#export').disabled=!total;
    $('#export').title = total ? '' : '學期內沒有可匯出的上課日期';
    $('#status').innerHTML = pairs.length ? icon('alert')+`${pairs.length} 組衝堂` : icon('check')+'無衝堂';
    $('#status').classList.toggle('alert',!!pairs.length);
    $('#status').title='查看整學期衝堂檢查結果';
    $('#list').innerHTML = ordered().map(c => {
      const warn = pairs.some(p=>p.a===c.id || p.b===c.id) ? '衝堂' : !meetings.get(c.id).length ? '無堂次' : '';
      return `<button class="row" style="${paint(c.color)}" data-action="edit" data-id="${c.id}" title="編輯${esc(c.name)}">
        <span class="dot"></span><span class="row-copy"><span class="row-title"><strong>${esc(c.name)}</strong>
        ${c.frequency==='all'?'':`<span class="period">${frequencies[c.frequency]}</span>`}
        ${warn?`<span class="alert">${warn}</span>`:''}</span>
        <small>${labels[c.day]}　${range(c)}</small></span>${icon('edit')}</button>`;
    }).join('') || `<div class="empty">${icon('book')}還沒有課程<br>點選「新增課程」或課表空格。</div>`;
    $('#offCount').textContent=state.excluded.length;
    $('#daysOff').innerHTML=state.excluded.length?`<div class="chips">${state.excluded.map(d =>
      `<button class="chip" data-action="holidays">${dateLabel(d)}（${labels[E.weekday(d)]}）</button>`).join('')}</div>`
      : '<p class="empty">設定國定假日或校內停課日，匯出時會自動略過這些日期。</p>';
    renderCalendar();
  }

  // Split concurrent blocks into columns, reusing a column when a class ends.
  function columns(courses) {
    let until=-1, group;
    const groups=[];
    for (const course of courses) {
      const start=minutes(course.start), end=minutes(course.end);
      if (start>=until) {
        group={items:[],ends:[]};
        groups.push(group);
      }
      let index=group.ends.findIndex(t=>t<=start);
      if (index<0) index=group.ends.length;
      group.ends[index]=end;
      group.items.push({course,index,start,end});
      until=Math.max(until,end);
    }
    return groups.flatMap(g=>g.items.map(item=>({...item,span:g.ends.length})));
  }
  function renderCalendar() {
    const grid=$('#grid'), n=$('#weekend').checked?7:5, courses=ordered();
    const start=Math.min(8,...courses.map(c=>Math.floor(minutes(c.start)/60)));
    const end=Math.max(17,...courses.map(c=>Math.ceil(minutes(c.end)/60)));
    const hours=end-start;
    const hoursHTML=callback=>Array.from({length:hours},(_,i)=>callback(i+start)).join('');
    grid.style.setProperty('--n',n);
    grid.style.setProperty('--hours',hours);
    let head='<div>時間</div>', body=`<div class="times">${hoursHTML(h=>`<span>${pad(h)}:00</span>`)}</div>`, visible=0;
    for (let day=1;day<=n;day++) {
      const date=week?dateFor(day):null;
      const off=date && state.excluded.includes(date);
      const out=date && (date<state.start || date>state.end);
      head+=`<div class="${off?'off':''}">${labels[day]}${date ? `<span class="date">${dateLabel(date)}</span>` : ''}</div>`;
      const slots=off || out ? '' : hoursHTML(h=>
        `<button class="slot" data-action="slot" data-day="${day}" data-hour="${h}" aria-label="新增${labels[day]} ${pad(h)}:00 課程"></button>`);
      const active=courses.filter(c=>c.day===day && (!date || meetings.get(c.id).includes(date)));
      visible+=active.length;
      const blocks=columns(active).map(({course:c,index,span,start:from,end:to})=>{
        const warning=pairs.some(p=>(p.a===c.id||p.b===c.id) && (!date||p.dates.includes(date)));
        const description=`${c.name}｜${frequencies[c.frequency]}${labels[day]} ${range(c)} ${c.room}${warning?'（衝堂）':''}`;
        const duration=to-from;
        const pos=`top:calc(${(from-start*60)/(60*hours)*100}% + 2px);height:calc(${duration/(hours*60)*100}% - 4px);left:calc(${index*100/span}% + 4px);width:calc(${100/span}% - 8px)`;
        return `<button class="block${warning?' clash':''}${duration<75||span>1?' short':''}" style="${paint(c.color)};${pos}" title="${esc(description)}" aria-label="${esc(description)}" data-action="edit" data-id="${c.id}">
          <strong>${esc(c.name)}${c.frequency!=='all'?`<b class="badge">${frequencies[c.frequency]}</b>`:''}</strong>
          ${duration>=55?`<span>${c.start}<span class="to"> – ${c.end}</span></span>`:''}
          ${duration>=85 && c.room?`<small>${icon('pin')}${esc(c.room)}</small>`:''}
        </button>`;
      }).join('');
      body+=`<div class="day${off?' off':out?' out':''}">${slots}${blocks}</div>`;
    }
    grid.innerHTML=`<div class="calendar-head">${head}</div><div class="body-grid">${body}</div>`;
    $('#total').textContent=week?`第 ${week} 週共 ${visible} 堂課`:`整學期共 ${total} 堂課`;
  }

  function openForm(title,content,submitText,onSave,extra='',destructive=false) {
    const close=`<button type="button" class="btn icon-only plain" aria-label="關閉" data-action="cancel">${icon('x')}</button>`;
    modal.innerHTML=`<form>
      <header class="dialog-heading"><h2 id="modalTitle">${title}</h2>${close}</header>
      <div class="dialog-content">${content}<p id="error" role="alert" hidden></p></div>
      ${submitText?`<footer class="dialog-actions">${extra}<span class="grow"></span>
        <button class="btn" type="button" data-action="cancel">取消</button>
        <button class="btn ${destructive?'destructive':'primary'}" type="submit">${submitText}</button>
      </footer>`:''}
    </form>`;
    const form=$('#modal form');
    form.onsubmit=event=>{
      event.preventDefault();
      try { onSave?.(Object.fromEntries(new FormData(form))); }
      catch (error) { showError(error.message); }
    };
    if (!modal.open) modal.showModal();
    modal.scrollTop=0;
    (form.querySelector('[autofocus]') || form.querySelector('[data-action=cancel]')).focus();
    return form;
  }
  function showError(message) {
    const box=$('#error');
    box.hidden=false;
    box.textContent=message;
    box.scrollIntoView({block:'nearest'});
  }
  function chooseDates(container,initial,courseOnly=false) {
    const dates=new Set(initial);
    const draw=()=>{
      container.querySelector('.chips').innerHTML=[...dates].sort().map(d =>
        `<button type="button" class="chip" data-date="${d}" aria-label="移除 ${d}">${dateLabel(d)}（${labels[E.weekday(d)]}）${icon('x')}</button>`).join('');
    };
    container.innerHTML=`<div class="inline"><input aria-label="${courseOnly?'單堂':'全校'}停課日期" type="date" min="${state.start}" max="${state.end}">
      <button type="button" class="btn tinted">加入</button></div><div class="chips"></div>`;
    const input=container.querySelector('input');
    const add=()=>{
      if (!input.value || !input.validity.valid) {
        showError(`請選擇 ${state.start} 至 ${state.end} 之間的日期。`);
        return false;
      }
      $('#error').hidden=true;
      dates.add(input.value);
      input.value='';
      draw();
      return true;
    };
    container.querySelector('button').onclick=add;
    container.querySelector('.chips').onclick=e=>{
      const date=e.target.closest('[data-date]')?.dataset.date;
      if (date) { dates.delete(date); draw(); }
    };
    draw();
    return ()=>{
      if (input.value && !add()) throw Error('停課日必須在學期內。');
      return [...dates].sort();
    };
  }
  function courseForm(existing,day=1,hour=9) {
    if (!existing && state.courses.length>=100) return notify('每份課表最多可加入 100 筆課程。');
    // Default to an available daytime slot. Explicit clicks keep their selected time.
    if (!existing && arguments.length===0) {
      const limit=$('#weekend').checked?7:5;
      search: for (let d=1;d<=limit;d++) {
        for (const h of [9,11,13,15,17,19]) {
          const occupied=state.courses.some(c=>c.day===d && minutes(c.start)<h*60+110 && minutes(c.end)>h*60);
          if (!occupied && E.courseDates(state,{day:d,frequency:'all'}).length) {
            day=d;
            hour=h;
            break search;
          }
        }
      }
    }
    const c=existing || {
      name:'',room:'',day,start:pad(hour)+':00',end:hour>=22?'23:59':pad(hour+1)+':50',
      frequency:'all',color:Object.keys(colors)[state.courses.length%Object.keys(colors).length],excluded:[]
    };
    const options=(dict,current)=>Object.entries(dict).filter(([,v])=>v).map(([k,v])=>
      `<option value="${k}" ${String(current)===k?'selected':''}>${v}</option>`).join('');
    const swatches=Object.entries(colors).map(([key,[name]])=>
      `<label style="${paint(key)}" title="${name}"><input type="radio" name="color" value="${key}" aria-label="${name}" ${c.color===key?'checked':''}><span>${icon('tick')}</span></label>`).join('');
    const body=`<div class="fields">
      <label>課程名稱<input name="name" autofocus required maxlength="100" value="${esc(c.name)}" placeholder="例如：微積分"></label>
      <label>教室（選填）<input name="room" maxlength="100" value="${esc(c.room)}" placeholder="例如：教學館 305"></label>
      <div class="two"><label>星期<select name="day">${options(labels,c.day)}</select></label>
        <label>上課週次<select name="frequency">${options(frequencies,c.frequency)}</select></label></div>
      <div class="two"><label>開始時間<input type="time" required name="start" value="${c.start}"></label>
        <label>結束時間<input type="time" required name="end" value="${c.end}"></label></div>
      <div>課程顏色<div class="swatches">${swatches}</div></div>
      <details ${c.excluded.length?'open':''}><summary>這門課的停課日</summary>
        <div class="dates"></div></details>
      <p class="hint" id="feedback" role="status"></p>
    </div>`;
    const remove=existing ? `<button class="btn icon-only destructive" title="刪除課程" aria-label="刪除課程" type="button" data-action="delete">${icon('trash')}</button>` : '';
    const read=data=>({
      id:existing?.id || newId(),day:Number(data.day),name:data.name.trim(),room:data.room.trim(),
      start:data.start,end:data.end,color:data.color,frequency:data.frequency
    });
    const form=openForm(existing?'編輯課程':'新增課程',body,existing?'儲存變更':'新增課程',data=>{
      const draft=read(data);
      if (!draft.name) return showError('請填寫課程名稱。');
      if (draft.start>=draft.end) return showError('結束時間必須晚於開始時間。跨夜課程請分成兩筆。');
      draft.excluded=readDates();
      const wrongDay=draft.excluded.find(d=>E.weekday(d)!==draft.day);
      if (wrongDay) return showError(`${wrongDay} 並非${labels[draft.day]}，請調整這門課的停課日。`);
      if (existing) Object.assign(existing,draft,{demo:false});
      else state.courses.push(draft);
      if (week && !E.courseDates(state,draft).includes(dateFor(draft.day))) week=0;
      commit(existing?'已更新課程':'已新增課程');
    },remove);
    const readDates=chooseDates(form.querySelector('.dates'),c.excluded,true);
    function update() {
      const draft=read(Object.fromEntries(new FormData(form)));
      const feedback=$('#feedback');
      if (!draft.start || !draft.end || draft.start>=draft.end) {
        feedback.textContent='請確認上課時間。';
        return;
      }
      draft.excluded=[...form.querySelectorAll('[data-date]')].map(el=>el.dataset.date);
      const check={...state,courses:[...state.courses.filter(other=>other!==existing),draft]};
      const clash=E.conflicts(check).filter(p=>p.b===draft.id);
      const num=E.courseDates(state,draft).length;
      feedback.textContent=`學期內共 ${num} 堂課。`+(clash.length?`與「${clash.map(p=>find(p.a).name).join('」、「')}」衝堂。`:'');
      feedback.classList.toggle('warning',!!clash.length || !num);
    }
    form.addEventListener('input',update);
    form.querySelector('.dates').addEventListener('click',update);
    form.querySelector('[data-action=delete]')?.addEventListener('click',()=>{
      openForm('刪除課程',`<p>確定要刪除「${esc(c.name)}」及這門課的停課紀錄嗎？</p>`,'刪除課程',()=>{
        state.courses=state.courses.filter(item=>item!==existing);
        commit('已刪除課程');
      },'',true);
    });
    update();
  }
  function settings() {
    const body=`<div class="fields"><div class="two">
      <label>開學日<input type="date" name="start" min="1980-01-01" max="9998-12-31" value="${state.start}" required></label>
      <label>學期結束日<input type="date" name="end" min="1980-01-01" max="9998-12-31" value="${state.end}" required></label>
      </div><div class="info" id="summary"></div>
      <p class="hint">開學日所在的週一到週日算第 1 週。停課不改變單雙週順序，學期起訖日都算在內。</p></div>`;
    const form=openForm('學期設定',body,'儲存設定',({start,end})=>{
      if (!validTerm(start,end)) return showError('請檢查日期順序，學期最長為 54 週。');
      state.start=start;
      state.end=end;
      for (const item of [state,...state.courses]) item.excluded=item.excluded.filter(d=>d>=start && d<=end);
      week=0;
      commit('學期日期已更新');
    });
    const update=()=>{
      const {start,end}=Object.fromEntries(new FormData(form));
      const count=[state,...state.courses].flatMap(c=>c.excluded).filter(d=>d<start || d>end).length;
      $('#summary').textContent=validTerm(start,end) ? `共 ${E.weekOf(start,end)} 週，使用台北時間（UTC+8）。` +
        (count?`儲存後會移除學期外的 ${count} 筆停課紀錄。`:''):'請確認學期起訖日，最多 54 週。';
    };
    form.oninput=update;
    update();
  }
  function holidays() {
    const form=openForm('全校停課日',`<div class="fields"><p>所有課程都會略過以下日期。單一課程停課，可在編輯課程時設定。</p>
      <div class="dates"></div><p class="hint">學期範圍為 ${range(state).replaceAll('-','/')}。</p></div>`,'儲存停課日',()=>{
      state.excluded=readDates();
      commit('已更新全校停課日');
    });
    const readDates=chooseDates(form.querySelector('.dates'),state.excluded);
  }

  function conflicts() {
    const sections=pairs.map(({a,b,dates})=>{
      const ca=find(a), cb=find(b);
      const start=ca.start>cb.start?ca.start:cb.start;
      const end=ca.end<cb.end?ca.end:cb.end;
      return `<details><summary>${esc(ca.name)} × ${esc(cb.name)}（${dates.length} 次）</summary>
        <p>${labels[ca.day]}　${start} – ${end}</p><p class="hint">${dates.map(d=>d.replaceAll('-','/')).join('、')}</p>
        <div class="chips">${[ca,cb].map(c=>`<button type="button" class="chip" data-action="edit" data-id="${c.id}">${icon('edit')}編輯${esc(c.name)}</button>`).join('')}</div></details>`;
    }).join('');
    openForm('整學期衝堂檢查',`<div class="fields"><p>${pairs.length?`共 ${pairs.length} 組衝堂。展開查看日期與重疊時間。`:'目前沒有衝堂。'}</p>${sections}
      <p class="hint">只有實際上課日期相同、時間重疊的課才會衝堂。已排除停課日與錯開的單雙週課程。</p></div>`,'完成',()=>modal.close());
  }
  function download(name,content,type) {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([content],{type}));
    a.download=name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function exportCalendar() {
    const missing=state.courses.filter(c=>!meetings.get(c.id).length);
    const warnings=[
      hasSamples()?'這份課表含範例課程。若只想匯出自己的課，請先「移除範例」。':'',
      pairs.length?`有 ${pairs.length} 組衝堂，繼續匯出會保留重疊的課程。`:'',
      missing.length?`學期內沒有上課日期，將略過「${esc(missing.map(c=>c.name).join('」、「'))}」。`:''
    ].filter(Boolean);
    openForm('匯出行事曆',`<div class="fields">
      <div class="info"><b>${state.courses.length-missing.length} 筆課程 · 共 ${total} 堂課</b>
      <p>${range(state).replaceAll('-','/')}（台北時間）</p></div>
      ${warnings.map(message=>`<p class="warning">${message}</p>`).join('')}
      <p>下載後，將 .ics 檔匯入支援 iCalendar 的行事曆。</p>
      <p class="hint">建議為這學期另建一個行事曆。檔案不會自動同步，重複匯入可能產生重複課程。</p></div>`,
      icon('download')+'下載 .ics',()=>{
        download(`課表-${state.start}.ics`,E.toICS(state),'text/calendar;charset=utf-8');
        modal.close();
        notify('已建立行事曆檔案');
      });
  }
  function manage() {
    openForm('資料管理',`<div class="fields"><p>課表只保存在這個瀏覽器。清除網站資料或移動檔案後，可能需要從備份還原。</p>
      <button type="button" class="btn" data-action="backup">${icon('download')}下載課表備份（JSON）</button>
      <button type="button" class="btn" data-action="restore">${icon('upload')}從 JSON 備份還原</button>
      <button type="button" class="btn destructive" data-action="reset">${icon('trash')}清空課表</button>
      <p class="hint">備份包含課名、教室與時間，請妥善保管。匯出的 .ics 僅供行事曆使用，無法在此還原。</p></div>`);
  }
  function help() {
    openForm('如何使用課曆',`<div class="guide">
      <h3>1　設定學期</h3><p>先移除範例，再填入開學及結束日期。第 1 週從開學日所在的星期一算起。</p>
      <h3>2　填入每週課程</h3><p>點課表空格或「新增課程」。同一門課一週上兩次，就新增兩筆不同時段。點課程即可修改或刪除。</p>
      <h3>3　確認停課和衝堂</h3><p>可設定全校或單科停課日。系統不會自動加入假日。選擇某一週即可查看該週實際上課情形。</p>
      <h3>4　匯出行事曆</h3><p>按「匯出行事曆」下載 .ics 檔，在你的行事曆使用匯入功能。時間以台北為準，其他時區會顯示當地時間。</p>
      <p class="hint">右上角「⋯」可以備份課表。所有資料皆在本機處理，不需要帳號或網路。</p></div>`,'知道了',()=>modal.close());
  }
  function changeWeek(value) {
    week=Math.max(0,Math.min(value,termWeeks()));
    render();
  }
  const actions={
    settings,holidays,conflicts,help,more:manage,export:exportCalendar,
    next:()=>changeWeek(week+1),prev:()=>changeWeek(week-1),
    add:()=>courseForm(),slot:({day,hour})=>courseForm(null,Number(day),Number(hour)),
    edit:({id})=>courseForm(find(id)),cancel:()=>modal.close(),
    clearDemo:()=>openForm('移除範例課程','<p>只會移除未修改的範例課程。你新增或編輯過的課程、學期設定與全校停課日都會保留。</p>','移除範例',()=>{
      state.courses=state.courses.filter(c=>!c.demo);
      week=0;
      commit('已移除範例，可以開始排課了');
    }),
    backup:()=>{
      download(`課表備份-${state.start}.json`,JSON.stringify(state,null,2),'application/json;charset=utf-8');
      modal.close();
      notify('已建立課表備份');
    },
    restore:()=>$('#file').click(),
    reset:()=>openForm('清空課表','<p>所有課程和停課日都會刪除，學期起訖日會保留。建議先下載備份。</p>','確認清空',()=>{
      state.courses=[];
      state.excluded=[];
      week=0;
      commit('已清空課表');
    },'',true)
  };
  $('#file').onchange=async event=>{
    const file=event.target.files[0];
    if (!file) return;
    event.target.value='';
    try {
      if (file.size>1024*1024) throw Error('請選擇不超過 1 MB 的 JSON 課表備份。');
      const next=restore(await file.text());
      openForm('還原課表',`<p>這份備份有 ${next.courses.length} 筆課程，學期為 ${range(next).replaceAll('-','/')}。還原將取代目前的課表，確定繼續嗎？</p>`,'確認還原',()=>{
        state=next;
        week=0;
        commit('已還原課表');
      });
    } catch (err) {
      showError(err instanceof SyntaxError?'讀取失敗，請選擇課曆的 JSON 備份。':err.message);
    }
  };
  $('#weekend').onchange=event=>{ weekends=event.target.checked; renderCalendar(); };
  $('#week').onchange=event=>changeWeek(Number(event.target.value));
  document.addEventListener('click',event=>{
    const el=event.target.closest('button[data-action]');
    if (el && !el.disabled && Object.hasOwn(actions,el.dataset.action)) actions[el.dataset.action](el.dataset);
  });
  render();
  if (firstLoadWarning) notify(firstLoadWarning);
})();
