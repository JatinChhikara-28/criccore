import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export default function DashboardDialog({ type, close, saved }) {
  const ref = useRef(null);
  const [error,setError] = useState("");
  const key = "criccore-preview-" + type;
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    if (!dialog.querySelector("form")) return;
    try {
      const data = JSON.parse(localStorage.getItem(key) || "{}");
      for (const field of dialog.querySelectorAll("input")) {
        if (data[field.name]) field.value = data[field.name];
      }
    } catch {
      dialog.querySelector("form").dataset.unavailable = "true";
    }
  }, [key]);

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    values.name = values.name.trim();
    if (!values.name) return setError("Enter a name.");
    try {
      localStorage.setItem(key, JSON.stringify(values));
    } catch {
      return setError("Browser storage is unavailable. Your changes were not saved.");
    }
    saved(type + " draft saved");
    close();
  }

  return <dialog ref={ref} className="card" aria-labelledby="dialog-title" onCancel={close}>
    <div className="panel-head">
      <h2 id="dialog-title">{type === "Scorecard" ? type : "New " + type.toLowerCase()}</h2>
      <button aria-label="Close" onClick={close} className="round"><X size={18}/></button>
    </div>
    {type === "Scorecard" ?
      <div className="space-y-4 mt-5">
        <p className="meta">Demo match · 20 overs</p>
        <p>Tigers <b className="float-right">179/6 (20)</b></p>
        <p>Falcons <b className="float-right">148/4 (16)</b></p>
        <hr/><p>Current run rate <b className="float-right">9.25</b></p>
        <p>Required run rate <b className="float-right">8.00</b></p>
        <p>32 runs needed from 24 balls</p>
      </div> :
      <form onSubmit={submit} className="grid gap-4 mt-4">
        <p className="meta">One local draft per type. Saving replaces your previous draft in this browser.</p>
        <label>{type === "Match" ? "Teams" : type + " name"}
          <input required maxLength={80} name="name" placeholder={type === "Match" ? "Falcons vs Tigers" : "City Cup"}/>
        </label>
        <label>Overs per innings<input required name="overs" type="number" min="1" max="65535" defaultValue="20"/></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Save draft</button>
      </form>}
  </dialog>;
}
