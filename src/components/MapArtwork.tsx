import { useEffect, useRef, useState } from "react";
import { publicAsset } from "../data/assets";
import "./MapArtwork.css";

/** Syntax: ResizeObserver measures the wrapper; CSS scales one fixed drawing.
 * Logic: preserve every Figma SVG layer and its relative geometry.
 * Connection: HousingMap adds buttons; this illustration is not geography.
 * Generated artwork below maps Figma nodes 205:159 and 205:352. */
export function MapArtwork({ nearby = false }: { nearby?: boolean }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const baseWidth = nearby ? 952 : 2218;
  const baseHeight = nearby ? 820 : 1570;
  const scale = Math.max(size.width / baseWidth, size.height / baseHeight);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    if (wrapper.current) observer.observe(wrapper.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={wrapper} className="map-artwork" aria-hidden="true">
      <div
        style={{
          width: baseWidth,
          height: baseHeight,
          left: (size.width - baseWidth * scale) / 2,
          top: (size.height - baseHeight * scale) / 2,
          transform: "scale(" + scale + ")",
          transformOrigin: "top left",
          position: "absolute",
        }}
      >
        {nearby ? <NearbyArtwork /> : <ExploreArtwork />}
      </div>
    </div>
  );
}
function ExploreArtwork() {
  return (
    <div
      className="absolute h-[1570px] left-0 overflow-clip top-0 w-[2218px]"
      data-node-id="205:159"
      data-name="Boston street map / illustrative vector reference"
    >
      <img
        alt=""
        className="absolute block inset-0 max-w-none size-full"
        src={publicAsset("civue/3d5aa.svg")}
      />
      <div
        className="absolute inset-[1.4%_83.36%_92.87%_10.14%]"
        data-node-id="205:161"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_73.26%_92.87%_19.39%]"
        data-node-id="205:162"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_65.73%_91.91%_28.63%]"
        data-node-id="205:163"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_55.64%_91.91%_37.87%]"
        data-node-id="205:164"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_45.54%_92.87%_47.11%]"
        data-node-id="205:165"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_38.01%_92.87%_56.36%]"
        data-node-id="205:166"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_27.91%_91.91%_65.6%]"
        data-node-id="205:167"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_17.81%_91.91%_74.84%]"
        data-node-id="205:168"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_0.18%_92.87%_93.33%]"
        data-node-id="205:169"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.4%_-9.92%_92.87%_102.57%]"
        data-node-id="205:170"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_91.75%_82.99%_0.9%]"
        data-node-id="205:171"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_84.22%_82.04%_10.14%]"
        data-node-id="205:172"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_74.12%_82.04%_19.39%]"
        data-node-id="205:173"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_64.02%_82.99%_28.63%]"
        data-node-id="205:174"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_56.49%_82.99%_37.87%]"
        data-node-id="205:175"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_46.39%_82.04%_47.11%]"
        data-node-id="205:176"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_36.29%_82.04%_56.36%]"
        data-node-id="205:177"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_18.67%_82.99%_74.84%]"
        data-node-id="205:178"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_8.57%_82.99%_84.08%]"
        data-node-id="205:179"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_1.04%_82.04%_93.33%]"
        data-node-id="205:180"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[11.27%_-9.06%_82.04%_102.57%]"
        data-node-id="205:181"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_92.61%_72.17%_0.9%]"
        data-node-id="205:182"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_82.51%_73.12%_10.14%]"
        data-node-id="205:183"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_74.98%_73.12%_19.39%]"
        data-node-id="205:184"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_64.88%_72.17%_28.63%]"
        data-node-id="205:185"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_54.78%_72.17%_37.87%]"
        data-node-id="205:186"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_37.15%_73.12%_56.36%]"
        data-node-id="205:187"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_27.05%_73.12%_65.6%]"
        data-node-id="205:188"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_19.52%_72.17%_74.84%]"
        data-node-id="205:189"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_9.42%_72.17%_84.08%]"
        data-node-id="205:190"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_-0.68%_73.12%_93.33%]"
        data-node-id="205:191"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[21.15%_-8.21%_73.12%_102.57%]"
        data-node-id="205:192"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_93.46%_63.25%_0.9%]"
        data-node-id="205:193"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_83.36%_62.29%_10.14%]"
        data-node-id="205:194"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_73.26%_62.29%_19.39%]"
        data-node-id="205:195"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_55.64%_63.25%_37.87%]"
        data-node-id="205:196"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_45.54%_63.25%_47.11%]"
        data-node-id="205:197"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_38.01%_62.29%_56.36%]"
        data-node-id="205:198"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_27.91%_62.29%_65.6%]"
        data-node-id="205:199"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_17.81%_63.25%_74.84%]"
        data-node-id="205:200"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_10.28%_63.25%_84.08%]"
        data-node-id="205:201"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_0.18%_62.29%_93.33%]"
        data-node-id="205:202"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[31.02%_-9.92%_62.29%_102.57%]"
        data-node-id="205:203"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_91.75%_52.42%_0.9%]"
        data-node-id="205:204"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_74.12%_53.38%_19.39%]"
        data-node-id="205:205"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_64.02%_53.38%_28.63%]"
        data-node-id="205:206"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_56.49%_52.42%_37.87%]"
        data-node-id="205:207"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_46.39%_52.42%_47.11%]"
        data-node-id="205:208"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_36.29%_53.38%_56.36%]"
        data-node-id="205:209"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_28.76%_53.38%_65.6%]"
        data-node-id="205:210"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_18.67%_52.42%_74.84%]"
        data-node-id="205:211"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_8.57%_52.42%_84.08%]"
        data-node-id="205:212"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.89%_-9.06%_53.38%_102.57%]"
        data-node-id="205:213"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_92.61%_43.5%_0.9%]"
        data-node-id="205:214"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_82.51%_43.5%_10.14%]"
        data-node-id="205:215"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_74.98%_42.55%_19.39%]"
        data-node-id="205:216"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_64.88%_42.55%_28.63%]"
        data-node-id="205:217"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_54.78%_43.5%_37.87%]"
        data-node-id="205:218"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_47.25%_43.5%_47.11%]"
        data-node-id="205:219"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_37.15%_42.55%_56.36%]"
        data-node-id="205:220"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_27.05%_42.55%_65.6%]"
        data-node-id="205:221"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_9.42%_43.5%_84.08%]"
        data-node-id="205:222"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_-0.68%_43.5%_93.33%]"
        data-node-id="205:223"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[50.76%_-8.21%_42.55%_102.57%]"
        data-node-id="205:224"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_93.46%_32.68%_0.9%]"
        data-node-id="205:225"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_83.36%_32.68%_10.14%]"
        data-node-id="205:226"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_73.26%_33.63%_19.39%]"
        data-node-id="205:227"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_65.73%_33.63%_28.63%]"
        data-node-id="205:228"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_55.64%_32.68%_37.87%]"
        data-node-id="205:229"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_45.54%_32.68%_47.11%]"
        data-node-id="205:230"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_27.91%_33.63%_65.6%]"
        data-node-id="205:231"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_17.81%_33.63%_74.84%]"
        data-node-id="205:232"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_10.28%_32.68%_84.08%]"
        data-node-id="205:233"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_0.18%_32.68%_93.33%]"
        data-node-id="205:234"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[60.64%_-9.92%_33.63%_102.57%]"
        data-node-id="205:235"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_91.75%_23.76%_0.9%]"
        data-node-id="205:236"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_84.22%_23.76%_10.14%]"
        data-node-id="205:237"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_74.12%_22.8%_19.39%]"
        data-node-id="205:238"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_64.02%_22.8%_28.63%]"
        data-node-id="205:239"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_46.39%_23.76%_47.11%]"
        data-node-id="205:240"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_36.29%_23.76%_56.36%]"
        data-node-id="205:241"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_28.76%_22.8%_65.6%]"
        data-node-id="205:242"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_18.67%_22.8%_74.84%]"
        data-node-id="205:243"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_8.57%_23.76%_84.08%]"
        data-node-id="205:244"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_1.04%_23.76%_93.33%]"
        data-node-id="205:245"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.51%_-9.06%_22.8%_102.57%]"
        data-node-id="205:246"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_92.61%_12.93%_0.9%]"
        data-node-id="205:247"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_82.51%_12.93%_10.14%]"
        data-node-id="205:248"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_64.88%_13.89%_28.63%]"
        data-node-id="205:249"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_54.78%_13.89%_37.87%]"
        data-node-id="205:250"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_47.25%_12.93%_47.11%]"
        data-node-id="205:251"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_37.15%_12.93%_56.36%]"
        data-node-id="205:252"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_27.05%_13.89%_65.6%]"
        data-node-id="205:253"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_19.52%_13.89%_74.84%]"
        data-node-id="205:254"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_9.42%_12.93%_84.08%]"
        data-node-id="205:255"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[80.38%_-0.68%_12.93%_93.33%]"
        data-node-id="205:256"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_83.36%_4.01%_10.14%]"
        data-node-id="205:257"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_73.26%_4.01%_19.39%]"
        data-node-id="205:258"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_65.73%_3.06%_28.63%]"
        data-node-id="205:259"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_55.64%_3.06%_37.87%]"
        data-node-id="205:260"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_45.54%_4.01%_47.11%]"
        data-node-id="205:261"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_38.01%_4.01%_56.36%]"
        data-node-id="205:262"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_27.91%_3.06%_65.6%]"
        data-node-id="205:263"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_17.81%_3.06%_74.84%]"
        data-node-id="205:264"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_0.18%_4.01%_93.33%]"
        data-node-id="205:265"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[90.25%_-9.92%_4.01%_102.57%]"
        data-node-id="205:266"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_91.75%_-5.86%_0.9%]"
        data-node-id="205:267"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_84.22%_-6.82%_10.14%]"
        data-node-id="205:268"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_74.12%_-6.82%_19.39%]"
        data-node-id="205:269"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_64.02%_-5.86%_28.63%]"
        data-node-id="205:270"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/959e8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_56.49%_-5.86%_37.87%]"
        data-node-id="205:271"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0348d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_46.39%_-6.82%_47.11%]"
        data-node-id="205:272"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_36.29%_-6.82%_56.36%]"
        data-node-id="205:273"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f51a0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_18.67%_-5.86%_74.84%]"
        data-node-id="205:274"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e9013.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_8.57%_-5.86%_84.08%]"
        data-node-id="205:275"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b4bff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_1.04%_-6.82%_93.33%]"
        data-node-id="205:276"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[100.13%_-9.06%_-6.82%_102.57%]"
        data-node-id="205:277"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b8b08.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.87%_-5.95%_82.8%_-5.41%]"
        data-node-id="205:278"
        data-name="Vector"
      >
        <div className="absolute inset-[-35.33%_-1.34%_-32.54%_-1.03%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e6b98.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[1.87%_-5.95%_82.8%_-5.41%]"
        data-node-id="205:279"
        data-name="Vector"
      >
        <div className="absolute inset-[-29.09%_-1.1%_-26.8%_-0.85%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/59b01.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[63.73%_60.32%_3.18%_9.02%]"
        data-node-id="205:280"
        data-name="Vector"
      >
        <img
          alt=""
          className="absolute block inset-0 max-w-none size-full"
          src={publicAsset("civue/f87b1.svg")}
        />
      </div>
      <div
        className="absolute inset-[17.2%_11.63%_53.5%_66.28%]"
        data-node-id="205:281"
        data-name="Vector"
      >
        <img
          alt=""
          className="absolute block inset-0 max-w-none size-full"
          src={publicAsset("civue/6dc43.svg")}
        />
      </div>
      <div
        className="absolute inset-[4.09%_-2.34%_95.22%_-1.35%]"
        data-node-id="205:282"
        data-name="Vector"
      >
        <div className="absolute inset-[-174.99%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/63dc9.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[4.09%_-2.34%_95.22%_-1.35%]"
        data-node-id="205:283"
        data-name="Vector"
      >
        <div className="absolute inset-[-9.21%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/c6c85.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[13.55%_-2.34%_85.35%_-1.35%]"
        data-node-id="205:284"
        data-name="Vector"
      >
        <div className="absolute inset-[-110.14%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/4d23c.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[13.55%_-2.34%_85.35%_-1.35%]"
        data-node-id="205:285"
        data-name="Vector"
      >
        <div className="absolute inset-[-5.8%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8a711.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[24.52%_-2.34%_73.72%_-1.35%]"
        data-node-id="205:286"
        data-name="Vector"
      >
        <div className="absolute inset-[-68.67%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/9600d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[24.52%_-2.34%_73.72%_-1.35%]"
        data-node-id="205:287"
        data-name="Vector"
      >
        <div className="absolute inset-[-3.61%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e6312.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[33.78%_-2.34%_65.61%_-1.35%]"
        data-node-id="205:288"
        data-name="Vector"
      >
        <div className="absolute inset-[-195.78%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f2cff.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[33.78%_-2.34%_65.61%_-1.35%]"
        data-node-id="205:289"
        data-name="Vector"
      >
        <div className="absolute inset-[-10.3%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/5a319.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[43.11%_-2.34%_55.73%_-1.35%]"
        data-node-id="205:290"
        data-name="Vector"
      >
        <div className="absolute inset-[-104.34%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/9830f.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[43.11%_-2.34%_55.73%_-1.35%]"
        data-node-id="205:291"
        data-name="Vector"
      >
        <div className="absolute inset-[-5.49%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/a2fae.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[54.14%_-2.34%_44.11%_-1.35%]"
        data-node-id="205:292"
        data-name="Vector"
      >
        <div className="absolute inset-[-69.22%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/34d3b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[54.14%_-2.34%_44.11%_-1.35%]"
        data-node-id="205:293"
        data-name="Vector"
      >
        <div className="absolute inset-[-3.64%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/9edb1.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[63.47%_-2.34%_35.99%_-1.35%]"
        data-node-id="205:294"
        data-name="Vector"
      >
        <div className="absolute inset-[-222.68%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/5add3.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[63.47%_-2.34%_35.99%_-1.35%]"
        data-node-id="205:295"
        data-name="Vector"
      >
        <div className="absolute inset-[-11.72%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/6ecab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[72.67%_-2.34%_26.11%_-1.35%]"
        data-node-id="205:296"
        data-name="Vector"
      >
        <div className="absolute inset-[-99.3%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/02106.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[72.67%_-2.34%_26.11%_-1.35%]"
        data-node-id="205:297"
        data-name="Vector"
      >
        <div className="absolute inset-[-5.23%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/80e2e.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[83.76%_-2.34%_14.51%_-1.35%]"
        data-node-id="205:298"
        data-name="Vector"
      >
        <div className="absolute inset-[-69.91%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/6df19.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[83.76%_-2.34%_14.51%_-1.35%]"
        data-node-id="205:299"
        data-name="Vector"
      >
        <div className="absolute inset-[-3.68%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/ed8ac.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.16%_-2.34%_6.37%_-1.35%]"
        data-node-id="205:300"
        data-name="Vector"
      >
        <div className="absolute inset-[-258.74%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/75f9e.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.16%_-2.34%_6.37%_-1.35%]"
        data-node-id="205:301"
        data-name="Vector"
      >
        <div className="absolute inset-[-13.62%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/860b5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[102.23%_-2.34%_-3.5%_-1.35%]"
        data-node-id="205:302"
        data-name="Vector"
      >
        <div className="absolute inset-[-94.9%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/da3c8.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[102.23%_-2.34%_-3.5%_-1.35%]"
        data-node-id="205:303"
        data-name="Vector"
      >
        <div className="absolute inset-[-4.99%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/5a673.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_96.39%_-3.82%_0.92%]"
        data-node-id="205:304"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-28.49%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/c298c.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_96.39%_-3.82%_0.92%]"
        data-node-id="205:305"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-1.68%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/71d3f.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_85.06%_-3.82%_12.85%]"
        data-node-id="205:306"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-36.6%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/db682.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_85.06%_-3.82%_12.85%]"
        data-node-id="205:307"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.15%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/39715.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_77.91%_-3.82%_21.85%]"
        data-node-id="205:308"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-320.73%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/687a4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_77.91%_-3.82%_21.85%]"
        data-node-id="205:309"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-18.87%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/73d7c.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_68.67%_-3.82%_29.58%]"
        data-node-id="205:310"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-43.56%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/ce4b5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_68.67%_-3.82%_29.58%]"
        data-node-id="205:311"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.56%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f0148.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_56.72%_-3.82%_40.58%]"
        data-node-id="205:312"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-28.38%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e8ea2.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_56.72%_-3.82%_40.58%]"
        data-node-id="205:313"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-1.67%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e39bd.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_50.18%_-3.82%_47.8%]"
        data-node-id="205:314"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-38.02%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/313d7.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_50.18%_-3.82%_47.8%]"
        data-node-id="205:315"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.24%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/076eb.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_40.82%_-3.82%_59.06%]"
        data-node-id="205:316"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-642.15%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/a3b9f.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_40.82%_-3.82%_59.06%]"
        data-node-id="205:317"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-37.77%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/ae7fa.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_29.85%_-3.82%_68.3%]"
        data-node-id="205:318"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-41.45%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/c1b3a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_29.85%_-3.82%_68.3%]"
        data-node-id="205:319"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.44%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/5e679.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_22.45%_-3.82%_74.84%]"
        data-node-id="205:320"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-28.32%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c2b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_22.45%_-3.82%_74.84%]"
        data-node-id="205:321"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-1.67%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f19ea.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_11.28%_-3.82%_86.79%]"
        data-node-id="205:322"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-39.63%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/a4484.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_11.28%_-3.82%_86.79%]"
        data-node-id="205:323"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.33%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/3e86e.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_3.97%_-3.82%_96.03%]"
        data-node-id="205:324"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-158254.55%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/4294e.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_3.97%_-3.82%_96.03%]"
        data-node-id="205:325"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-9309.09%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f8a18.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_-5.28%_-3.82%_103.34%]"
        data-node-id="205:326"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-39.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/be42e.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-2.55%_-5.28%_-3.82%_103.34%]"
        data-node-id="205:327"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.33%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/99bad.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[43.35%_-4.15%_39.34%_-2.71%]"
        data-node-id="205:328"
        data-name="Vector"
      >
        <div className="absolute inset-[-17.84%_-0.15%_-17.84%_-0.29%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/6bce2.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[43.35%_-4.15%_39.34%_-2.71%]"
        data-node-id="205:329"
        data-name="Vector"
      >
        <div className="absolute inset-[-14.16%_-0.12%_-14.16%_-0.23%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/37b1b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[43.35%_-4.15%_39.34%_-2.71%]"
        data-node-id="205:330"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.66%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/2a9c9.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[63.69%_-4.15%_25.51%_-4.51%]"
        data-node-id="205:331"
        data-name="Vector"
      >
        <div className="absolute inset-[-13.15%_-0.56%_-15.33%_-0.21%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/30afd.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[63.69%_-4.15%_25.51%_-4.51%]"
        data-node-id="205:332"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.52%_0_-1.77%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/dc591.svg")}
          />
        </div>
      </div>
      <div
        className="[word-break:break-word] absolute contents inset-[6.82%_20.96%_3.25%_7.21%] leading-[normal] text-[#697471] whitespace-nowrap"
        data-node-id="205:333"
        data-name="Group"
      >
        <p
          className="absolute font-['DM_Sans:Bold'] font-bold inset-[29.11%_61.81%_64.39%_23.44%] text-[78px]"
          data-node-id="205:334"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          ALLSTON
        </p>
        <p
          className="absolute font-['DM_Sans:Bold'] font-bold inset-[74.33%_20.96%_20.45%_64.02%] text-[63px]"
          data-node-id="205:335"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          BROOKLINE
        </p>
        <p
          className="absolute font-['DM_Sans:Italic'] font-normal inset-[17.32%_81.51%_79.55%_9.02%] italic text-[38px]"
          data-node-id="205:336"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Charles River
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[6.82%_36.29%_90.45%_56.36%] text-[33px]"
          data-node-id="205:337"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Cambridge
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[41.21%_59.29%_56.05%_32.46%] text-[33px]"
          data-node-id="205:338"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Brighton Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[64.65%_34.31%_32.42%_51.85%] text-[35px]"
          data-node-id="205:339"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Commonwealth Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[58.47%_85.08%_38.85%_7.21%] text-[32px]"
          data-node-id="205:340"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Harvard Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[22.17%_21.15%_75.16%_70.78%] text-[32px]"
          data-node-id="205:341"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Western Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[84.08%_76.19%_13.44%_17.13%] text-[30px]"
          data-node-id="205:342"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Ringer Park
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[94.2%_21.28%_3.25%_68.53%] text-[31px]"
          data-node-id="205:343"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Coolidge Corner
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[46.56%_35.3%_51.02%_55%] text-[29px]"
          data-node-id="205:344"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Packards Corner
        </p>
      </div>
      <div
        className="absolute contents inset-[47.71%_20.15%_31.15%_55.41%]"
        data-node-id="205:345"
        data-name="Group"
      >
        <div
          className="absolute inset-[47.71%_41.79%_48.34%_55.41%]"
          data-node-id="205:346"
          data-name="Vector"
        >
          <div className="absolute inset-[-7.26%]">
            <img
              alt=""
              className="block max-w-none size-full"
              src={publicAsset("civue/4bad1.svg")}
            />
          </div>
        </div>
        <p
          className="[word-break:break-word] absolute font-['DM_Sans:Bold'] font-bold inset-[48.34%_42.83%_48.98%_56.31%] leading-[normal] text-[#43816e] text-[32px] whitespace-nowrap"
          data-node-id="205:347"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          T
        </p>
        <div
          className="absolute inset-[64.9%_20.15%_31.15%_77.05%]"
          data-node-id="205:348"
          data-name="Vector"
        >
          <div className="absolute inset-[-7.26%]">
            <img
              alt=""
              className="block max-w-none size-full"
              src={publicAsset("civue/4bad1.svg")}
            />
          </div>
        </div>
        <p
          className="[word-break:break-word] absolute font-['DM_Sans:Bold'] font-bold inset-[65.54%_21.19%_31.78%_77.95%] leading-[normal] text-[#43816e] text-[32px] whitespace-nowrap"
          data-node-id="205:349"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          T
        </p>
      </div>
      <div
        className="absolute inset-[96.5%_83.09%_1.27%_1.13%]"
        data-node-id="205:350"
        data-name="Vector"
      >
        <img
          alt=""
          className="absolute block inset-0 max-w-none size-full"
          src={publicAsset("civue/5718f.svg")}
        />
      </div>
      <p
        className="[word-break:break-word] absolute font-['DM_Sans:Regular'] font-normal inset-[96.69%_85.98%_1.59%_1.89%] leading-[normal] text-[#54665d] text-[21px] whitespace-nowrap"
        data-node-id="205:351"
        style={{ fontVariationSettings: '"opsz" 14' }}
      >
        BOSTON AREA · MAP STUDY
      </p>
    </div>
  );
}

function NearbyArtwork() {
  return (
    <div
      className="absolute h-[820px] left-0 overflow-clip top-0 w-[952px]"
      data-node-id="205:352"
      data-name="Neighborhood street map / illustrative crop"
    >
      <div
        className="absolute inset-[-20.75%_-26.13%_6.83%_-12.5%]"
        data-node-id="205:353"
        data-name="Vector"
      >
        <img
          alt=""
          className="absolute block inset-0 max-w-none size-full"
          src={publicAsset("civue/99db0.svg")}
        />
      </div>
      <div
        className="absolute inset-[-19.15%_89.44%_112.62%_1.56%]"
        data-node-id="205:354"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_75.44%_112.62%_14.37%]"
        data-node-id="205:355"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_65%_111.53%_27.19%]"
        data-node-id="205:356"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_51%_111.53%_40%]"
        data-node-id="205:357"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_37%_112.62%_52.81%]"
        data-node-id="205:358"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_26.56%_112.62%_65.63%]"
        data-node-id="205:359"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_12.56%_111.53%_78.44%]"
        data-node-id="205:360"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_-1.44%_111.53%_91.25%]"
        data-node-id="205:361"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_-25.88%_112.62%_116.88%]"
        data-node-id="205:362"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-19.15%_-39.88%_112.62%_129.69%]"
        data-node-id="205:363"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_101.06%_101.37%_-11.25%]"
        data-node-id="205:364"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_90.63%_100.28%_1.56%]"
        data-node-id="205:365"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_76.63%_100.28%_14.37%]"
        data-node-id="205:366"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_62.63%_101.37%_27.19%]"
        data-node-id="205:367"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_52.19%_101.37%_40%]"
        data-node-id="205:368"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_38.19%_100.28%_52.81%]"
        data-node-id="205:369"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_24.19%_100.28%_65.63%]"
        data-node-id="205:370"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_-0.25%_101.37%_91.25%]"
        data-node-id="205:371"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_-14.25%_101.37%_104.06%]"
        data-node-id="205:372"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_-24.69%_100.28%_116.88%]"
        data-node-id="205:373"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-7.9%_-38.69%_100.28%_129.69%]"
        data-node-id="205:374"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_102.25%_89.04%_-11.25%]"
        data-node-id="205:375"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_88.25%_90.13%_1.56%]"
        data-node-id="205:376"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_77.81%_90.13%_14.37%]"
        data-node-id="205:377"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_63.81%_89.04%_27.19%]"
        data-node-id="205:378"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_49.81%_89.04%_40%]"
        data-node-id="205:379"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_25.37%_90.13%_65.63%]"
        data-node-id="205:380"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_11.37%_90.13%_78.44%]"
        data-node-id="205:381"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_0.94%_89.04%_91.25%]"
        data-node-id="205:382"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_-13.06%_89.04%_104.06%]"
        data-node-id="205:383"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_-27.06%_90.13%_116.88%]"
        data-node-id="205:384"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[3.34%_-37.5%_90.13%_129.69%]"
        data-node-id="205:385"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_103.44%_78.88%_-11.25%]"
        data-node-id="205:386"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_89.44%_77.79%_1.56%]"
        data-node-id="205:387"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_75.44%_77.79%_14.37%]"
        data-node-id="205:388"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_51%_78.88%_40%]"
        data-node-id="205:389"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_37%_78.88%_52.81%]"
        data-node-id="205:390"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_26.56%_77.79%_65.63%]"
        data-node-id="205:391"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_12.56%_77.79%_78.44%]"
        data-node-id="205:392"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_-1.44%_78.88%_91.25%]"
        data-node-id="205:393"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_-11.88%_78.88%_104.06%]"
        data-node-id="205:394"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_-25.88%_77.79%_116.88%]"
        data-node-id="205:395"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[14.59%_-39.88%_77.79%_129.69%]"
        data-node-id="205:396"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_101.06%_66.54%_-11.25%]"
        data-node-id="205:397"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_76.63%_67.63%_14.37%]"
        data-node-id="205:398"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_62.63%_67.63%_27.19%]"
        data-node-id="205:399"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_52.19%_66.54%_40%]"
        data-node-id="205:400"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_38.19%_66.54%_52.81%]"
        data-node-id="205:401"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_24.19%_67.63%_65.63%]"
        data-node-id="205:402"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_13.75%_67.63%_78.44%]"
        data-node-id="205:403"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_-0.25%_66.54%_91.25%]"
        data-node-id="205:404"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_-14.25%_66.54%_104.06%]"
        data-node-id="205:405"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[25.84%_-38.69%_67.63%_129.69%]"
        data-node-id="205:406"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_102.25%_56.39%_-11.25%]"
        data-node-id="205:407"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_88.25%_56.39%_1.56%]"
        data-node-id="205:408"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_77.81%_55.3%_14.37%]"
        data-node-id="205:409"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_63.81%_55.3%_27.19%]"
        data-node-id="205:410"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_49.81%_56.39%_40%]"
        data-node-id="205:411"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_39.38%_56.39%_52.81%]"
        data-node-id="205:412"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_25.37%_55.3%_65.63%]"
        data-node-id="205:413"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_11.37%_55.3%_78.44%]"
        data-node-id="205:414"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_-13.06%_56.39%_104.06%]"
        data-node-id="205:415"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_-27.06%_56.39%_116.88%]"
        data-node-id="205:416"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[37.08%_-37.5%_55.3%_129.69%]"
        data-node-id="205:417"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_103.44%_44.05%_-11.25%]"
        data-node-id="205:418"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_89.44%_44.05%_1.56%]"
        data-node-id="205:419"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_75.44%_45.14%_14.37%]"
        data-node-id="205:420"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_65%_45.14%_27.19%]"
        data-node-id="205:421"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_51%_44.05%_40%]"
        data-node-id="205:422"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_37%_44.05%_52.81%]"
        data-node-id="205:423"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_12.56%_45.14%_78.44%]"
        data-node-id="205:424"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_-1.44%_45.14%_91.25%]"
        data-node-id="205:425"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_-11.88%_44.05%_104.06%]"
        data-node-id="205:426"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_-25.88%_44.05%_116.88%]"
        data-node-id="205:427"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[48.33%_-39.88%_45.14%_129.69%]"
        data-node-id="205:428"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_101.06%_33.89%_-11.25%]"
        data-node-id="205:429"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_90.63%_33.89%_1.56%]"
        data-node-id="205:430"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_76.63%_32.8%_14.37%]"
        data-node-id="205:431"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_62.63%_32.8%_27.19%]"
        data-node-id="205:432"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_38.19%_33.89%_52.81%]"
        data-node-id="205:433"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_24.19%_33.89%_65.63%]"
        data-node-id="205:434"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_13.75%_32.8%_78.44%]"
        data-node-id="205:435"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_-0.25%_32.8%_91.25%]"
        data-node-id="205:436"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_-14.25%_33.89%_104.06%]"
        data-node-id="205:437"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_-24.69%_33.89%_116.88%]"
        data-node-id="205:438"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[59.58%_-38.69%_32.8%_129.69%]"
        data-node-id="205:439"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_102.25%_21.56%_-11.25%]"
        data-node-id="205:440"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_88.25%_21.56%_1.56%]"
        data-node-id="205:441"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_63.81%_22.64%_27.19%]"
        data-node-id="205:442"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_49.81%_22.64%_40%]"
        data-node-id="205:443"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_39.38%_21.56%_52.81%]"
        data-node-id="205:444"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_25.37%_21.56%_65.63%]"
        data-node-id="205:445"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_11.37%_22.64%_78.44%]"
        data-node-id="205:446"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_0.94%_22.64%_91.25%]"
        data-node-id="205:447"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_-13.06%_21.56%_104.06%]"
        data-node-id="205:448"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[70.83%_-27.06%_21.56%_116.88%]"
        data-node-id="205:449"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_89.44%_11.4%_1.56%]"
        data-node-id="205:450"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_75.44%_11.4%_14.37%]"
        data-node-id="205:451"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_65%_10.31%_27.19%]"
        data-node-id="205:452"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_51%_10.31%_40%]"
        data-node-id="205:453"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_37%_11.4%_52.81%]"
        data-node-id="205:454"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_26.56%_11.4%_65.63%]"
        data-node-id="205:455"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_12.56%_10.31%_78.44%]"
        data-node-id="205:456"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_-1.44%_10.31%_91.25%]"
        data-node-id="205:457"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_-25.88%_11.4%_116.88%]"
        data-node-id="205:458"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[82.07%_-39.88%_11.4%_129.69%]"
        data-node-id="205:459"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_101.06%_0.15%_-11.25%]"
        data-node-id="205:460"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_90.63%_-0.94%_1.56%]"
        data-node-id="205:461"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_76.63%_-0.94%_14.37%]"
        data-node-id="205:462"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_62.63%_0.15%_27.19%]"
        data-node-id="205:463"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0924a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_52.19%_0.15%_40%]"
        data-node-id="205:464"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/7cf17.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_38.19%_-0.94%_52.81%]"
        data-node-id="205:465"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_24.19%_-0.94%_65.63%]"
        data-node-id="205:466"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/57c5b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_-0.25%_0.15%_91.25%]"
        data-node-id="205:467"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/91bab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_-14.25%_0.15%_104.06%]"
        data-node-id="205:468"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.11%_-0.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/65cd5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_-24.69%_-0.94%_116.88%]"
        data-node-id="205:469"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.8%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/8e0c4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[93.32%_-38.69%_-0.94%_129.69%]"
        data-node-id="205:470"
        data-name="Vector"
      >
        <div className="absolute inset-[-0.95%_-0.69%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/45a41.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-18.62%_-34.38%_101.16%_-20%]"
        data-node-id="205:471"
        data-name="Vector"
      >
        <div className="absolute inset-[-35.33%_-1.34%_-32.54%_-1.03%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/acece.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-18.62%_-34.38%_101.16%_-20%]"
        data-node-id="205:472"
        data-name="Vector"
      >
        <div className="absolute inset-[-29.09%_-1.1%_-26.8%_-0.85%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/958b7.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[51.86%_57.5%_10.45%_0]"
        data-node-id="205:473"
        data-name="Vector"
      >
        <img
          alt=""
          className="absolute block inset-0 max-w-none size-full"
          src={publicAsset("civue/3af95.svg")}
        />
      </div>
      <div
        className="absolute inset-[-1.16%_-10%_67.78%_79.38%]"
        data-node-id="205:474"
        data-name="Vector"
      >
        <img
          alt=""
          className="absolute block inset-0 max-w-none size-full"
          src={publicAsset("civue/d0c2f.svg")}
        />
      </div>
      <div
        className="absolute inset-[-16.09%_-29.38%_115.3%_-14.38%]"
        data-node-id="205:475"
        data-name="Vector"
      >
        <div className="absolute inset-[-174.99%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/fe392.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-16.09%_-29.38%_115.3%_-14.38%]"
        data-node-id="205:476"
        data-name="Vector"
      >
        <div className="absolute inset-[-9.21%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b27bc.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-5.31%_-29.38%_104.06%_-14.38%]"
        data-node-id="205:477"
        data-name="Vector"
      >
        <div className="absolute inset-[-110.14%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/d0cb2.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-5.31%_-29.38%_104.06%_-14.38%]"
        data-node-id="205:478"
        data-name="Vector"
      >
        <div className="absolute inset-[-5.8%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/fec68.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[7.19%_-29.38%_90.8%_-14.38%]"
        data-node-id="205:479"
        data-name="Vector"
      >
        <div className="absolute inset-[-68.67%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/24a36.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[7.19%_-29.38%_90.8%_-14.38%]"
        data-node-id="205:480"
        data-name="Vector"
      >
        <div className="absolute inset-[-3.61%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/9565a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[17.73%_-29.38%_81.56%_-14.38%]"
        data-node-id="205:481"
        data-name="Vector"
      >
        <div className="absolute inset-[-195.78%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/1e540.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[17.73%_-29.38%_81.56%_-14.38%]"
        data-node-id="205:482"
        data-name="Vector"
      >
        <div className="absolute inset-[-10.3%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b3dea.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[28.36%_-29.38%_70.32%_-14.38%]"
        data-node-id="205:483"
        data-name="Vector"
      >
        <div className="absolute inset-[-104.34%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/77ea4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[28.36%_-29.38%_70.32%_-14.38%]"
        data-node-id="205:484"
        data-name="Vector"
      >
        <div className="absolute inset-[-5.49%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/36917.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.93%_-29.38%_57.08%_-14.38%]"
        data-node-id="205:485"
        data-name="Vector"
      >
        <div className="absolute inset-[-69.22%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b6126.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[40.93%_-29.38%_57.08%_-14.38%]"
        data-node-id="205:486"
        data-name="Vector"
      >
        <div className="absolute inset-[-3.64%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/a606d.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[51.56%_-29.38%_47.82%_-14.38%]"
        data-node-id="205:487"
        data-name="Vector"
      >
        <div className="absolute inset-[-222.68%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/67da6.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[51.56%_-29.38%_47.82%_-14.38%]"
        data-node-id="205:488"
        data-name="Vector"
      >
        <div className="absolute inset-[-11.72%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/9efab.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[62.04%_-29.38%_36.58%_-14.38%]"
        data-node-id="205:489"
        data-name="Vector"
      >
        <div className="absolute inset-[-99.3%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/49824.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[62.04%_-29.38%_36.58%_-14.38%]"
        data-node-id="205:490"
        data-name="Vector"
      >
        <div className="absolute inset-[-5.23%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/098f6.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[74.67%_-29.38%_23.36%_-14.38%]"
        data-node-id="205:491"
        data-name="Vector"
      >
        <div className="absolute inset-[-69.91%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/df7d5.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[74.67%_-29.38%_23.36%_-14.38%]"
        data-node-id="205:492"
        data-name="Vector"
      >
        <div className="absolute inset-[-3.68%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/432f7.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[85.38%_-29.38%_14.08%_-14.38%]"
        data-node-id="205:493"
        data-name="Vector"
      >
        <div className="absolute inset-[-258.74%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/23bfd.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[85.38%_-29.38%_14.08%_-14.38%]"
        data-node-id="205:494"
        data-name="Vector"
      >
        <div className="absolute inset-[-13.62%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b684e.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[95.71%_-29.38%_2.84%_-14.38%]"
        data-node-id="205:495"
        data-name="Vector"
      >
        <div className="absolute inset-[-94.9%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/75e23.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[95.71%_-29.38%_2.84%_-14.38%]"
        data-node-id="205:496"
        data-name="Vector"
      >
        <div className="absolute inset-[-4.99%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e52b4.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_107.5%_2.47%_-11.23%]"
        data-node-id="205:497"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-28.49%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/3d049.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_107.5%_2.47%_-11.23%]"
        data-node-id="205:498"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-1.68%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/fc539.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_91.79%_2.47%_5.31%]"
        data-node-id="205:499"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-36.6%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f6897.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_91.79%_2.47%_5.31%]"
        data-node-id="205:500"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.15%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/3d9d1.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_81.88%_2.47%_17.79%]"
        data-node-id="205:501"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-320.73%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0f9a7.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_81.88%_2.47%_17.79%]"
        data-node-id="205:502"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-18.87%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/f7630.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_69.06%_2.47%_28.5%]"
        data-node-id="205:503"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-43.56%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/ab552.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_69.06%_2.47%_28.5%]"
        data-node-id="205:504"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.56%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/3f3f7.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_52.51%_2.47%_43.75%]"
        data-node-id="205:505"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-28.38%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/9be80.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_52.51%_2.47%_43.75%]"
        data-node-id="205:506"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-1.67%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/529b0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_43.44%_2.47%_53.77%]"
        data-node-id="205:507"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-38.02%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/1eb9b.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_43.44%_2.47%_53.77%]"
        data-node-id="205:508"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.24%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/41259.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_30.46%_2.47%_69.38%]"
        data-node-id="205:509"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-642.15%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/af9f2.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_30.46%_2.47%_69.38%]"
        data-node-id="205:510"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-37.77%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/9de3c.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_15.25%_2.47%_82.19%]"
        data-node-id="205:511"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-41.45%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/6a5e6.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_15.25%_2.47%_82.19%]"
        data-node-id="205:512"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.44%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0dc02.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_5%_2.47%_91.25%]"
        data-node-id="205:513"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-28.32%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/55ae3.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_5%_2.47%_91.25%]"
        data-node-id="205:514"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-1.67%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e63fa.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_-10.49%_2.47%_107.81%]"
        data-node-id="205:515"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-39.63%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/1578a.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_-10.49%_2.47%_107.81%]"
        data-node-id="205:516"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.33%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/b6dd0.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_-20.63%_2.47%_120.62%]"
        data-node-id="205:517"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-10.12px]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/c5c05.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_-20.63%_2.47%_120.62%]"
        data-node-id="205:518"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-0.59px_0_-0.6px]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/5876e.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_-33.44%_2.47%_130.76%]"
        data-node-id="205:519"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-39.61%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/470d7.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[-23.65%_-33.44%_2.47%_130.76%]"
        data-node-id="205:520"
        data-name="Vector"
      >
        <div className="absolute inset-[0_-2.33%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/d2173.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[28.63%_-31.87%_51.64%_-16.25%]"
        data-node-id="205:521"
        data-name="Vector"
      >
        <div className="absolute inset-[-17.84%_-0.15%_-17.84%_-0.29%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/e4b94.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[28.63%_-31.87%_51.64%_-16.25%]"
        data-node-id="205:522"
        data-name="Vector"
      >
        <div className="absolute inset-[-14.16%_-0.12%_-14.16%_-0.23%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/221a7.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[28.63%_-31.87%_51.64%_-16.25%]"
        data-node-id="205:523"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.66%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/81538.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[51.81%_-31.88%_35.88%_-18.75%]"
        data-node-id="205:524"
        data-name="Vector"
      >
        <div className="absolute inset-[-13.15%_-0.56%_-15.33%_-0.21%]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/aad61.svg")}
          />
        </div>
      </div>
      <div
        className="absolute inset-[51.81%_-31.88%_35.88%_-18.75%]"
        data-node-id="205:525"
        data-name="Vector"
      >
        <div className="absolute inset-[-1.52%_0_-1.77%_0]">
          <img
            alt=""
            className="block max-w-none size-full"
            src={publicAsset("civue/0f17e.svg")}
          />
        </div>
      </div>
      <div
        className="[word-break:break-word] absolute contents inset-[-12.98%_2.64%_10.5%_-2.5%] leading-[normal] text-[#697471] whitespace-nowrap"
        data-node-id="205:526"
        data-name="Group"
      >
        <p
          className="absolute font-['DM_Sans:Bold'] font-bold inset-[12.41%_59.52%_80.27%_20%] text-[46.41px]"
          data-node-id="205:527"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          ALLSTON
        </p>
        <p
          className="absolute font-['DM_Sans:Bold'] font-bold inset-[63.93%_2.64%_30.09%_76.25%] text-[37.485px]"
          data-node-id="205:528"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          BROOKLINE
        </p>
        <p
          className="absolute font-['DM_Sans:Italic'] font-normal inset-[-1.01%_85.5%_97.47%_0] italic text-[22.61px]"
          data-node-id="205:529"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Charles River
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[-12.98%_23.77%_109.81%_65.63%] text-[19.635px]"
          data-node-id="205:530"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Cambridge
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[26.2%_55.42%_70.63%_32.5%] text-[19.635px]"
          data-node-id="205:531"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Brighton Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[52.9%_20.35%_43.8%_59.38%] text-[20.825px]"
          data-node-id="205:532"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Commonwealth Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[45.86%_91.37%_51.09%_-2.5%] text-[19.04px]"
          data-node-id="205:533"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Harvard Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[4.5%_2.72%_92.45%_85.62%] text-[19.04px]"
          data-node-id="205:534"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Western Ave
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[75.03%_79.09%_22.16%_11.25%] text-[17.85px]"
          data-node-id="205:535"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Ringer Park
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[86.57%_2.79%_10.5%_82.5%] text-[18.445px]"
          data-node-id="205:536"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Coolidge Corner
        </p>
        <p
          className="absolute font-['DM_Sans:Regular'] font-normal inset-[32.3%_22.38%_65.02%_63.75%] text-[17.255px]"
          data-node-id="205:537"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          Packards Corner
        </p>
      </div>
      <div
        className="absolute contents inset-[33.6%_1.81%_42.31%_64.31%]"
        data-node-id="205:538"
        data-name="Group"
      >
        <div
          className="absolute inset-[33.6%_31.81%_61.9%_64.31%]"
          data-node-id="205:539"
          data-name="Vector"
        >
          <div className="absolute inset-[-7.26%]">
            <img
              alt=""
              className="block max-w-none size-full"
              src={publicAsset("civue/93365.svg")}
            />
          </div>
        </div>
        <p
          className="[word-break:break-word] absolute font-['DM_Sans:Bold'] font-bold inset-[34.33%_33.18%_62.62%_65.56%] leading-[normal] text-[#43816e] text-[19.04px] whitespace-nowrap"
          data-node-id="205:540"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          T
        </p>
        <div
          className="absolute inset-[53.19%_1.81%_42.31%_94.31%]"
          data-node-id="205:541"
          data-name="Vector"
        >
          <div className="absolute inset-[-7.26%]">
            <img
              alt=""
              className="block max-w-none size-full"
              src={publicAsset("civue/93365.svg")}
            />
          </div>
        </div>
        <p
          className="[word-break:break-word] absolute font-['DM_Sans:Bold'] font-bold inset-[53.92%_3.18%_43.03%_95.56%] leading-[normal] text-[#43816e] text-[19.04px] whitespace-nowrap"
          data-node-id="205:542"
          style={{ fontVariationSettings: '"opsz" 14' }}
        >
          T
        </p>
      </div>
      <div
        className="absolute inset-[89.18%_89.06%_8.28%_-10.94%]"
        data-node-id="205:543"
        data-name="Vector"
      >
        <img
          alt=""
          className="absolute block inset-0 max-w-none size-full"
          src={publicAsset("civue/a5257.svg")}
        />
      </div>
      <p
        className="[word-break:break-word] absolute font-['DM_Sans:Regular'] font-normal inset-[89.4%_93.07%_8.65%_-9.88%] leading-[normal] text-[#54665d] text-[12.495px] whitespace-nowrap"
        data-node-id="205:544"
        style={{ fontVariationSettings: '"opsz" 14' }}
      >
        BOSTON AREA · MAP STUDY
      </p>
    </div>
  );
}
