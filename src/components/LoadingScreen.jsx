export default function LoadingScreen({ caption = "Загрузка…" }) {
  return (
    <div className="splash splash-plain">
      <div className="splash-center">
        <h1 className="splash-title splash-title-plain">Desatka</h1>
        <p className="splash-footer splash-footer-plain">{caption}</p>
      </div>
    </div>
  );
}
