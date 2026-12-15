import React,{useEffect,useState} from "react";
import {Routes,Route,Navigate,Link,useNavigate} from "react-router-dom";
import {MapPin,LogOut,Users,ClipboardCheck,Mail,RefreshCw} from "lucide-react";
import api from "./api";

function Login({ onLogin }) {
  const [role, setRole] = useState("student");
  const [email, setEmail] = useState("student@example.com");
  const [password, setPassword] = useState("Student@123");
  const [error, setError] = useState("");

  const chooseRole = (selectedRole) => {
    setRole(selectedRole);
    setError("");

    if (selectedRole === "student") {
      setEmail("student@example.com");
      setPassword("Student@123");
    } else {
      setEmail("admin@example.com");
      setPassword("Admin@123");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const r = await api.post("/auth/login", { email, password });

      if (r.data.user.role !== role) {
        setError(`Please use a ${role} account.`);
        return;
      }

      localStorage.setItem("token", r.data.token);
      onLogin(r.data.user);
    } catch (e) {
      setError(e.response?.data?.error || "Login failed");
    }
  };

  return (
    <div className="login-wrap">
      <form className="login card" onSubmit={submit}>
        <div className="brand-icon">
          <MapPin />
        </div>

        <h1>Lab Attendance</h1>
        <p className="muted">Select your portal to continue</p>

        <div style={{ display: "flex", gap: "10px", margin: "20px 0" }}>
          <button
            type="button"
            className={role === "student" ? "primary" : "ghost"}
            onClick={() => chooseRole("student")}
            style={{ flex: 1 }}
          >
            Student Login
          </button>

          <button
            type="button"
            className={role === "admin" ? "primary" : "ghost"}
            onClick={() => chooseRole("admin")}
            style={{ flex: 1 }}
          >
            Admin Login
          </button>
        </div>

        <label>Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label>Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {error && <p className="error">{error}</p>}

        <button className="primary full" type="submit">
          Sign in as {role === "student" ? "Student" : "Admin"}
        </button>
      </form>
    </div>
  );
}
function Shell({user,onLogout,children}){return <div className="app"><aside className="sidebar"><div className="logo"><MapPin/> LabTrack</div><div className="nav-label">WORKSPACE</div>{user.role==="admin"?<><Link to="/"><ClipboardCheck/> Overview</Link><Link to="/students"><Users/> Students</Link></>:<><Link to="/"><ClipboardCheck/> My attendance</Link></>}<div className="side-bottom"><div className="user-chip"><div className="avatar">{user.name?.[0]}</div><div><b>{user.name}</b><small>{user.role}</small></div></div><button className="ghost logout" onClick={onLogout}><LogOut size={16}/> Sign out</button></div></aside><main className="main"><header><div><span className="eyebrow">ATTENDANCE MANAGEMENT</span><h2>{user.role==="admin"?"Admin dashboard":"Student dashboard"}</h2></div><span className="date">{new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric"})}</span></header>{children}</main></div>}
function StudentHome(){
 const [lab,setLab]=useState(null),[records,setRecords]=useState([]),[message,setMessage]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const load=async()=>{try{const [l,r]=await Promise.all([api.get("/lab"),api.get("/attendance/mine")]);setLab(l.data);setRecords(r.data.records);}catch(e){setError(e.response?.data?.error||"Could not load attendance");}};
 useEffect(()=>{load();},[]);
 const mark=()=>{setMessage("");setError("");setBusy(true);if(!navigator.geolocation){setError("This browser does not support location.");setBusy(false);return;}navigator.geolocation.getCurrentPosition(async pos=>{try{const r=await api.post("/attendance/mark",{latitude:pos.coords.latitude,longitude:pos.coords.longitude});setMessage(`${r.data.message} (about ${r.data.distanceMeters} m from lab)`);await load();}catch(e){setError(e.response?.data?.error||"Attendance failed");}finally{setBusy(false);}},err=>{setError(err.code===1?"Location permission denied. Allow location for localhost.":"Unable to get your location. Try again near a window.");setBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});};
 const present=records.length;
 return <><section className="welcome"><div><span className="eyebrow light">LOCATION VERIFIED ATTENDANCE</span><h1>Good to see you!</h1><p>Attendance can only be marked inside your authorized laboratory area.</p></div><div className="welcome-pin"><MapPin size={34}/></div></section><div className="grid two"><div className="card"><div className="card-head"><h3>Mark today's attendance</h3><span className="pill">GPS check</span></div><p className="muted">Your current location will be checked against <b>{lab?.name||"the configured lab"}</b>.</p><div className="location-note"><MapPin size={19}/><span>Allowed radius: <b>{lab?.radius??"—"} metres</b></span></div><button className="primary" onClick={mark} disabled={busy}>{busy?<><RefreshCw className="spin" size={16}/> Checking location…</>:<><MapPin size={17}/> Mark attendance</>}</button>{message&&<p className="success">{message}</p>}{error&&<p className="error">{error}</p>}<p className="hint">Please enable location permission. Location is checked by the server before attendance is saved.</p></div><div className="card"><h3>Attendance snapshot</h3><div className="big-number">{present}</div><p className="muted">Attendance records marked</p><div className="status-line"><span className="dot green"></span> Present records are saved securely</div></div></div><div className="card"><h3>My attendance history</h3><div className="table-wrap"><table><thead><tr><th>Date</th><th>Time</th><th>Distance</th><th>Status</th></tr></thead><tbody>{records.length?records.map((r,i)=><tr key={i}><td>{r.attendance_date}</td><td>{new Date(r.attendance_time).toLocaleTimeString()}</td><td>{Math.round(r.distance_m)} m</td><td><span className="status present">Present</span></td></tr>):<tr><td colSpan="4" className="empty">No attendance records yet.</td></tr>}</tbody></table></div></div></>;
}
function AdminHome(){
 const [data,setData]=useState(null),[date,setDate]=useState(new Date().toISOString().slice(0,10)),[msg,setMsg]=useState(""),[err,setErr]=useState(""),[busy,setBusy]=useState(false);
 const load=async()=>{setErr("");try{const r=await api.get("/admin/summary",{params:{date}});setData(r.data);}catch(e){setErr(e.response?.data?.error||"Unable to load summary");}};
 useEffect(()=>{load();},[date]);
 const reminders=async()=>{setBusy(true);setMsg("");setErr("");try{const r=await api.post("/admin/reminders",{date});setMsg(`${r.data.message}. Sent: ${r.data.sent}, failed: ${r.data.failed}.`);}catch(e){setErr(e.response?.data?.error||"Email reminder failed");}finally{setBusy(false);}};
 return <><div className="toolbar"><div><h3>Attendance overview</h3><p className="muted">Daily attendance summary and absent student follow-up.</p></div><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></div>{err&&<p className="error">{err}</p>}{data&&<><div className="stats"><div className="stat card"><span>Total students</span><b>{data.total}</b><small>Registered students</small></div><div className="stat card"><span>Present</span><b className="green-text">{data.present}</b><small>Marked present</small></div><div className="stat card"><span>Absent</span><b className="red-text">{data.absent}</b><small>Not marked present</small></div><div className="stat card"><span>Attendance rate</span><b>{data.percentage}%</b><small>For selected date</small></div></div><div className="card"><div className="card-head"><div><h3>Student attendance</h3><p className="muted">{data.date} · {data.students.length} students</p></div><button className="primary" onClick={reminders} disabled={busy||data.absent===0}><Mail size={16}/>{busy?"Sending…":"Send absent reminders"}</button></div>{msg&&<p className="success">{msg}</p>}<div className="table-wrap"><table><thead><tr><th>Student</th><th>Student ID</th><th>Department</th><th>Email</th><th>Status</th></tr></thead><tbody>{data.students.map(s=><tr key={s.id}><td><b>{s.name}</b></td><td>{s.student_id}</td><td>{s.department}</td><td>{s.email}</td><td><span className={`status ${s.status}`}>{s.status}</span></td></tr>)}</tbody></table></div></div></>}</>;
}
function Students(){
 const [students,setStudents]=useState([]),[form,setForm]=useState({name:"",email:"",password:"Student@123",studentId:"",department:""}),[msg,setMsg]=useState(""),[err,setErr]=useState("");
 const load=()=>api.get("/admin/students").then(r=>setStudents(r.data.students)).catch(e=>setErr(e.response?.data?.error||"Failed to load"));
 useEffect(()=>{load();},[]);
 const submit=async e=>{e.preventDefault();setMsg("");setErr("");try{await api.post("/admin/students",form);setMsg("Student added successfully.");setForm({name:"",email:"",password:"Student@123",studentId:"",department:""});load();}catch(e){setErr(e.response?.data?.error||"Could not add student");}};
 return <><div className="toolbar"><div><h3>Student management</h3><p className="muted">Add student accounts to the attendance system.</p></div></div><div className="card"><h3>Add student</h3><form className="student-form" onSubmit={submit}>{Object.entries({name:"Full name",email:"Email",password:"Temporary password",studentId:"Student ID",department:"Department"}).map(([k,label])=><label key={k}>{label}<input required type={k==="email"?"email":"text"} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}<button className="primary">Add student</button></form>{msg&&<p className="success">{msg}</p>}{err&&<p className="error">{err}</p>}</div><div className="card"><h3>Registered students ({students.length})</h3><div className="table-wrap"><table><thead><tr><th>Name</th><th>ID</th><th>Department</th><th>Email</th></tr></thead><tbody>{students.map(s=><tr key={s.id}><td>{s.name}</td><td>{s.student_id}</td><td>{s.department}</td><td>{s.email}</td></tr>)}</tbody></table></div></div></>;
}
export default function App(){
 const [user,setUser]=useState(null),[checking,setChecking]=useState(true),nav=useNavigate();
 useEffect(()=>{const token=localStorage.getItem("token");if(token)api.get("/me").then(r=>setUser(r.data.user)).catch(()=>localStorage.removeItem("token")).finally(()=>setChecking(false));else setChecking(false);},[]);
 const logout=()=>{localStorage.removeItem("token");setUser(null);nav("/");};
 if(checking)return <div className="loading">Loading…</div>;
 if(!user)return <Login onLogin={setUser}/>;
 return <Shell user={user} onLogout={logout}><Routes><Route path="/" element={user.role==="admin"?<AdminHome/>:<StudentHome/>}/><Route path="/students" element={user.role==="admin"?<Students/>:<Navigate to="/"/>}/><Route path="*" element={<Navigate to="/"/>}/></Routes></Shell>;
}
