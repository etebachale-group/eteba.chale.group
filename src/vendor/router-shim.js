(function(){
  var React = window.React;
  if (!React) return;
  var createContext = React.createContext;
  var useState = React.useState, useEffect = React.useEffect, useMemo = React.useMemo, useContext = React.useContext;

  function parsePath() {
    var h = window.location.hash || '#/';
    var idx = h.indexOf('?');
    var path = (idx >= 0 ? h.slice(1, idx) : h.slice(1)) || '/';
    var search = idx >= 0 ? h.slice(idx) : '';
    return { pathname: path.replace(/#+/g,'#'), search: search, hash: '' };
  }

  function compileMatcher(pattern) {
    var keys = [];
    var reStr = '^' + pattern
      .replace(/\/+/g,'/')
      .replace(/\//g,'\\/')
      .replace(/:(\w+)/g, function(_, k){ keys.push(k); return '([^/]+)'; })
      + '$';
    return { re: new RegExp(reStr), keys: keys };
  }

  function matchPath(pattern, pathname) {
    if (pattern === '*' || pattern === undefined) return { params: {}, matched: true };
    var m = compileMatcher(pattern).re.exec(pathname);
    if (!m) return { matched: false };
    var keys = compileMatcher(pattern).keys;
    var params = {};
    for (var i=0;i<keys.length;i++) params[keys[i]] = decodeURIComponent(m[i+1] || '');
    return { matched: true, params: params };
  }

  var RouterCtx = createContext({ location: parsePath(), navigate: function(){}, params: {} });

  function HashRouter(props) {
    var _a = useState(parsePath()), loc = _a[0], setLoc = _a[1];
    useEffect(function(){
      function onHash(){ setLoc(parsePath()); }
      window.addEventListener('hashchange', onHash);
      if (!window.location.hash) window.location.hash = '#/';
      return function(){ window.removeEventListener('hashchange', onHash); };
    }, []);
    var navigate = useMemo(function(){
      return function(to, options){
        if (typeof to === 'number') { history.go(to); return; }
        if (!String(to).startsWith('#')) to = '#' + to;
        if (options && options.replace) window.location.replace(to);
        else window.location.hash = to.slice(1);
      };
    }, []);
    var ctx = useMemo(function(){ return { location: loc, navigate: navigate, params: {} }; }, [loc, navigate]);
    return React.createElement(RouterCtx.Provider, { value: ctx }, props.children);
  }

  function Routes(props) {
    var ctx = useContext(RouterCtx);
    var pathname = ctx.location.pathname;
    var element = null, params = {};
    React.Children.forEach(props.children, function(child){
      if (element || !child || !child.props) return;
      var p = child.props.path || child.props.index && '/';
      var m = matchPath(p, pathname);
      if (m.matched) { element = child.props.element; params = m.params || {}; }
    });
    var next = React.createElement(RouterCtx.Provider, { value: { location: ctx.location, navigate: ctx.navigate, params: params } }, element);
    return next;
  }

  function Route() { return null; }

  function useNavigate(){ return useContext(RouterCtx).navigate; }
  function useLocation(){ return useContext(RouterCtx).location; }
  function useParams(){ return useContext(RouterCtx).params; }

  function Link(props){
    var to = props.to || '/';
    var navigate = useNavigate();
    function onClick(e){ if (props.onClick) props.onClick(e); if (e.defaultPrevented) return; e.preventDefault(); navigate(to); }
    var href = String(to).startsWith('#') ? to : ('#' + to);
    var cn = props.className || '';
    return React.createElement('a', { href: href, className: cn, onClick: onClick }, props.children);
  }

  function NavLink(props){
    var location = useLocation();
    var active = location.pathname === props.to;
    var cn = (props.className || '') + (active ? ' active' : '');
    return React.createElement(Link, Object.assign({}, props, { className: cn }));
  }

  window.ReactRouterDOM = {
    HashRouter: HashRouter,
    BrowserRouter: HashRouter, // alias for simplicity
    Routes: Routes,
    Route: Route,
    Link: Link,
    NavLink: NavLink,
    useNavigate: useNavigate,
    useParams: useParams,
    useLocation: useLocation
  };
})();
