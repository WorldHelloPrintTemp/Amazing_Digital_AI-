import { Switch, Route, Router as WouterRouter } from "wouter";
import Simulation from "@/pages/Simulation";

function App() {
  return (
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
      <Switch>
        <Route path="/" component={Simulation} />
        <Route component={Simulation} />
      </Switch>
    </WouterRouter>
  );
}

export default App;
