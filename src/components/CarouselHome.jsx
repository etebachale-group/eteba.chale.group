const { Carousel, Button } = ReactBootstrap;

function CarouselHome() {
  const [slides, setSlides] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(()=>{
    api.getCarousel().then(setSlides).catch(()=>setSlides([])).finally(()=>setLoading(false));
  },[]);
  if (loading || slides.length===0) return null;
  return (
    <Carousel
      className="mb-4 rounded overflow-hidden shadow-sm carousel-advanced"
      fade
      indicators
      controls
  interval={8000}
      pause="hover"
      touch
      keyboard
      wrap
    >
      {slides.map((s, i)=> (
        <Carousel.Item key={i}>
          <div className="ratio ratio-21x9 carousel-advanced-frame">
            {s.image && (
              <img
                src={s.image}
                alt={s.title||('Slide '+(i+1))}
                className={`d-block w-100 object-fit-cover kb-img ${i % 2 === 0 ? 'kb-pan-a' : 'kb-pan-b'}`}
                loading="lazy"
                decoding="async"
              />
            )}
            <div className="carousel-overlay"/>
          </div>
          {(s.title || s.text || (s.buttons && s.buttons.length>0)) && (
            <Carousel.Caption className="text-start caption-anim">
              {s.title && <h3 className="mb-2 fw-bold">{s.title}</h3>}
              {s.text && <p className="mb-3 lead">{s.text}</p>}
              {Array.isArray(s.buttons) && s.buttons.length>0 && (
                <div className="d-flex flex-wrap gap-2">
                  {s.buttons.map((b, idx)=> (
                    <Button
                      key={idx}
                      onClick={async (e)=>{ try { if (b.id) await api.trackCarouselClick(b.id); } catch(_){} }}
                      as="a"
                      href={b.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant={b.variant||'primary'}
                      size="sm"
                    >{b.label}</Button>
                  ))}
                </div>
              )}
            </Carousel.Caption>
          )}
        </Carousel.Item>
      ))}
    </Carousel>
  );
}

window.CarouselHome = CarouselHome;
