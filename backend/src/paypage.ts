// Minimal self-contained page served by the API at /pay/<token>. It only talks to /api/public/pay/<same token>/*.
export const payPage = (
  deepLink: string,
  fallback: string,
) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>INFINCODE payment</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f2fb;color:#21143D}
.w{max-width:440px;margin:0 auto;padding:16px}.h{background:#21143D;color:#fff;border-radius:16px;padding:18px;margin-bottom:12px}
.h b{font-size:20px;letter-spacing:.5px}.h small{display:block;color:#b9b0ff;margin-top:2px}
.c{background:#fff;border-radius:16px;padding:16px;margin-bottom:12px;box-shadow:0 1px 4px #21143d14}
.amt{font-size:32px;font-weight:800}.mut{color:#6b6780;font-size:13px}
img.qr{width:100%;max-width:280px;display:block;margin:8px auto;border-radius:12px;border:1px solid #e5e3f0}
label{display:block;font-weight:600;font-size:14px;margin:12px 0 4px}input[type=text]{width:100%;padding:13px;border:1px solid #cfcae6;border-radius:10px;font-size:16px;text-transform:uppercase}
button,a.b{display:block;width:100%;text-align:center;padding:14px;border-radius:12px;border:0;background:#5140D9;color:#fff;font-size:16px;font-weight:700;margin-top:14px;text-decoration:none}
a.o{background:#fff;color:#5140D9;border:1px solid #5140D9}.err{color:#b3261e;font-size:14px;margin-top:8px}.ok{color:#146c2e}
</style></head><body><div class="w">
<div class="h"><b>INFINCODE</b><small>Technology. Innovation. Growth.</small></div>
<div id="app" class="c">Loading…</div></div>
<script>
const T=location.pathname.split('/').pop(),API='/api/public/pay/'+T;
const $=s=>document.querySelector(s),app=$('#app'),rs=p=>'₹'+(p/100).toLocaleString('en-IN');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function j(u,o){const r=await fetch(u,o),d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong');return d}
function done(msg){app.innerHTML='<div class="ok"><b>'+esc(msg)+'</b></div><p class="mut">We will verify your payment and activate your subscription. You will get a notification in the app.</p><a class="b" href="${deepLink}?status=submitted">Return to the app</a><a class="b o" href="${fallback}">Open on web</a>'}
(async()=>{try{const d=await j(API);
if(d.submitted)return done('Payment already submitted');
app.innerHTML='<div class="mut">'+esc(d.shopName)+'</div><div class="amt">'+rs(d.amountPaise)+'</div><div class="mut">Subscription for '+d.days+' days · pay to '+esc(d.payeeName)+'</div>'
+(d.hasQr?'<img class="qr" alt="INFINCODE payment QR" src="'+API+'/qr">':'<p class="err">Payment QR is not set up yet. Contact support.</p>')
+(d.upiId?'<p class="mut">UPI ID: <b>'+esc(d.upiId)+'</b></p>':'')+(d.upiLink?'<a class="b o" href="'+esc(d.upiLink)+'">Open my UPI app</a>':'')
+(d.instructions?'<p class="mut">'+esc(d.instructions)+'</p>':'')
+'<label>UTR / reference number *</label><input type="text" id="utr" maxlength="30" autocomplete="off" placeholder="e.g. 412345678901"><label>Payment screenshot (optional)</label><input type="file" id="f" accept="image/png,image/jpeg,image/webp"><div class="err" id="e"></div><button id="go">I have paid, submit</button>'
+'<p class="mut">Your subscription starts only after INFINCODE verifies the payment.</p>';
$('#go').onclick=async()=>{const b=$('#go'),e=$('#e');e.textContent='';b.disabled=true;try{
const utr=$('#utr').value.trim();if(!/^[A-Za-z0-9]{8,30}$/.test(utr))throw new Error('Enter the UTR / reference number (8-30 letters and numbers)');
let id;const f=$('#f').files[0];if(f){if(f.size>5242880)throw new Error('Screenshot is larger than 5 MB');id=(await j(API+'/screenshot',{method:'POST',body:f})).fileId}
await j(API+'/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({utr,screenshotFileId:id})});done('Payment submitted')}catch(x){e.textContent=x.message;b.disabled=false}}
}catch(x){app.innerHTML='<div class="err">'+esc(x.message)+'</div>'}})();
</script></body></html>`
