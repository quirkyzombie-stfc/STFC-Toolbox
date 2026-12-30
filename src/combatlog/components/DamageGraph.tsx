import * as React from "react";
import { useEffect, useState, useRef } from "react";
import { FormControl, InputLabel, Select, MenuItem, SelectChangeEvent } from "@mui/material";
import { CombatLogParsedData, GameData, RawCombatLog } from "../util/combatLog";
import { getStats } from "../util/combatLogStats";
import { roundTo2Digits, infinityToEmpty, shortNumber } from "../util/format";
import * as d3 from "d3";

export interface DamageGraphProps {
  parsedData: CombatLogParsedData;
  input: RawCombatLog;
  data: GameData;
  csv: boolean;
}

const percent = (x: number) =>
  Number.isFinite(x) ? `${roundTo2Digits(100 * x)}%` : "";

export const DamageGraph = ({ parsedData, input, data, csv }: DamageGraphProps) => {
  const ships = parsedData.allShips;

  const [currentShip, setCurrentShip] = useState(ships[0]);

  const svgRef = useRef(null);

  //draws chart
  useEffect(() => {
    const svg = d3.select(svgRef.current);
    const attacks = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => 1,
    ).sum;
    const hits = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => !x.crit,
      (x) => 1,
    ).sum;
    const crits = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => x.crit,
      (x) => 1,
    ).sum;
    const hitBaseDmg = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => !x.crit,
      (x) => (x.base_min + x.base_max) / 2,
    ).sum;
    const critBaseDmg = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => x.crit,
      (x) => (x.base_min + x.base_max) / 2,
    ).sum;
    const hitStdDmg = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => !x.crit,
      (x) => x.std_damage,
    ).sum;
    const critStdDmg = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => x.crit,
      (x) => x.std_damage,
    ).sum;
    const stdDamage = hitStdDmg + critStdDmg;
    const stdMitigated = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.std_mitigated,
    ).sum;
    const isoDamage = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.iso_damage,
    ).sum;
    const isoMitigated = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.iso_mitigated,
    ).sum;
    const polaronDamage = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.polaron_damage,
    ).sum;
    const polaronMitigated = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.polaron_mitigated,
    ).sum;
    const infusionDamage = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.infusion_damage,
    ).sum;
    const infusionMitigated = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.infusion_mitigated,
    ).sum;
    const stdNonMitigated = stdDamage - stdMitigated;
    const isoNonMitigated = isoDamage - isoMitigated;
    const polaronNonMitigated = polaronDamage - polaronMitigated;
    const infusionNonMitigated = infusionDamage - infusionMitigated;
    const nonMitigated =
      stdNonMitigated + isoNonMitigated + polaronNonMitigated + infusionNonMitigated;
    const hhpDamage = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.hhp,
    ).sum;
    const shpDamage = getStats(
      parsedData.stats.ships[currentShip.shipId].damageOut,
      (x) => true,
      (x) => x.shp,
    ).sum;

    const x0 = 100;
    const y0 = 100;
    const m = 20;
    const minNodeHeight = 40;
    const s = 800 / Math.max(stdDamage + isoDamage + polaronDamage + infusionDamage, 1e-6);

    interface NodeCoords {
      x0: number;
      x1: number;
      y0: number;
      y1: number;
    }
    interface LinkCoords {
      leftX: number;
      leftY0: number;
      leftY1: number;
      rightX: number;
      rightY0: number;
      rightY1: number;
    }
    function nodeAt(x: number, y0: number, h: number): NodeCoords {
      return {
        x0: x,
        x1: x + 150,
        y0: y0,
        y1: y0 + Math.max(h, minNodeHeight),
      };
    }
    function linkBetween(
      left: NodeCoords,
      leftY0: number,
      leftY1: number,
      right: NodeCoords,
      rightY0: number,
      rightY1: number,
    ): LinkCoords {
      const leftH = left.y1 - left.y0;
      const rightH = right.y1 - right.y0;
      return {
        leftX: left.x1,
        leftY0: left.y0 + leftY0 * leftH,
        leftY1: left.y0 + leftY1 * leftH,
        rightX: right.x0,
        rightY0: right.y0 + rightY0 * rightH,
        rightY1: right.y0 + rightY1 * rightH,
      };
    }
    // Links are collected and drawn before the nodes, so nodes are never
    // covered by link areas. Links with non-finite coordinates (e.g. from a
    // division by zero) are skipped entirely.
    const pendingLinks: (() => void)[] = [];
    const pendingNodes: (() => void)[] = [];
    function drawNode(c: NodeCoords, label1: string, label2: string) {
      pendingNodes.push(() => {
        const xM = (c.x0 + c.x1) / 2;
        const yM = (c.y0 + c.y1) / 2;

        const context = d3.path();
        context.moveTo(c.x0, c.y0);
        context.lineTo(c.x1, c.y0);
        context.lineTo(c.x1, c.y1);
        context.lineTo(c.x0, c.y1);
        context.closePath();

        svg
          .append("path")
          .attr("fill", "#9ecae1")
          .style("stroke", "black")
          .attr("d", context as any);
        svg
          .append("text")
          .text(label1)
          .attr("text-anchor", "middle")
          .attr("x", xM)
          .attr("y", yM)
          .attr("dy", -10)
          .attr("font-size", 13)
          .style("paint-order", "stroke")
          .attr("stroke", "white")
          .attr("stroke-width", 3)
          .attr("stroke-linejoin", "round");
        svg
          .append("text")
          .text(label2)
          .attr("text-anchor", "middle")
          .attr("x", xM)
          .attr("y", yM)
          .attr("dy", 10)
          .attr("font-size", 13)
          .style("paint-order", "stroke")
          .attr("stroke", "white")
          .attr("stroke-width", 3)
          .attr("stroke-linejoin", "round");
      });
    }
    function drawLink(c: LinkCoords, label: string) {
      if (
        !Number.isFinite(
          c.leftX + c.leftY0 + c.leftY1 + c.rightX + c.rightY0 + c.rightY1,
        )
      ) {
        return;
      }
      pendingLinks.push(() => {
        const context = d3.path();
        const xM = (c.leftX + c.rightX) / 2;
        const yM = (c.leftY0 + c.leftY1 + c.rightY0 + c.rightY1) / 4;
        context.moveTo(c.leftX, c.leftY0);
        context.bezierCurveTo(xM, c.leftY0, xM, c.rightY0, c.rightX, c.rightY0);
        context.lineTo(c.rightX, c.rightY1);
        context.bezierCurveTo(xM, c.rightY1, xM, c.leftY1, c.leftX, c.leftY1);
        context.closePath();

        svg
          .append("path")
          .attr("fill", "#deebf7")
          .style("stroke", "black")
          .attr("d", context as any);
        svg
          .append("text")
          .text(label)
          .attr("text-anchor", "middle")
          .attr("x", xM)
          .attr("y", yM)
          .attr("font-size", 12)
          .style("paint-order", "stroke")
          .attr("stroke", "white")
          .attr("stroke-width", 3)
          .attr("stroke-linejoin", "round");
      });
    }

    const width = 1750;
    const height = 1500;
    const format = d3.format(",.0f");

    svg.selectAll("*").remove();

    svg
      .attr("width", width)
      .attr("height", height)
      .attr("viewBox", [0, 0, width, height])
      .attr("style", "max-width: 100%; height: auto;");

    const nodeHitDmg = nodeAt(500, y0, hitStdDmg * s);
    const nodeCritDmg = nodeAt(500, nodeHitDmg.y1 + m, critStdDmg * s);
    // The base damage nodes are stacked instead of centered on the (potentially
    // tiny) hit/crit damage nodes, which made them overlap each other.
    const nodeHitBase = nodeAt(250, y0, 200);
    const nodeCritBase = nodeAt(250, nodeHitBase.y1 + m, 200);
    const nodeAttacks = nodeAt(0, (nodeHitBase.y0 + nodeCritBase.y1) / 2 - 100, 200);

    // Damage types by source (x=750): standard, iso, polaron, infusion
    const nodeStdDmg = nodeAt(750, y0, stdDamage * s);
    const nodeIsoDmg = nodeAt(750, nodeStdDmg.y1 + 6 * m, isoDamage * s);
    const nodePolDmg = nodeAt(750, nodeIsoDmg.y1 + 6 * m, polaronDamage * s);
    const nodeInfDmg = nodeAt(750, nodePolDmg.y1 + 6 * m, infusionDamage * s);

    // Mitigated endpoints by damage type (x=1000, top). They sit directly right
    // of the damage type nodes so the mitigated links stay short and never pass
    // over the non-mitigated column (which used to happen when the endpoints
    // were placed all the way at x=1550).
    const nodeStdMit = nodeAt(1000, y0, stdMitigated * s);
    const nodeIsoMit = nodeAt(1000, nodeStdMit.y1 + m, isoMitigated * s);
    const nodePolMit = nodeAt(1000, nodeIsoMit.y1 + m, polaronMitigated * s);
    const nodeInfMit = nodeAt(1000, nodePolMit.y1 + m, infusionMitigated * s);

    // Non-mitigated parts of each damage type (x=1000, below the mitigated ones)
    const nodeStdNonMit = nodeAt(1000, nodeInfMit.y1 + 4 * m, stdNonMitigated * s);
    const nodeIsoNonMit = nodeAt(1000, nodeStdNonMit.y1 + m, isoNonMitigated * s);
    const nodePolNonMit = nodeAt(1000, nodeIsoNonMit.y1 + m, polaronNonMitigated * s);
    const nodeInfNonMit = nodeAt(1000, nodePolNonMit.y1 + m, infusionNonMitigated * s);

    // Total non-mitigated damage (x=1250)
    const nodeNonMit = nodeAt(1250, nodeStdNonMit.y0 + m / 2, nonMitigated * s);

    // Damage that actually landed (x=1500)
    const nodeShp = nodeAt(1500, nodeNonMit.y0, shpDamage * s);
    const nodeHhp = nodeAt(1500, nodeShp.y1 + m, hhpDamage * s);

    drawNode(nodeAttacks, `${attacks}`, `shots`);

    if (attacks > 0) {
      drawLink(
        linkBetween(nodeAttacks, 0, hits / attacks, nodeHitBase, 0, 1),
        percent(hits / attacks),
      );
      drawLink(
        linkBetween(nodeAttacks, hits / attacks, 1, nodeCritBase, 0, 1),
        percent(crits / attacks),
      );
    }

    drawNode(nodeHitBase, `${shortNumber(hitBaseDmg)}`, `hit base dmg`);
    drawNode(nodeCritBase, `${shortNumber(critBaseDmg)}`, `crit base dmg`);

    drawLink(
      linkBetween(nodeHitBase, 0, 1, nodeHitDmg, 0, 1),
      hitBaseDmg > 0 ? `x${(hitStdDmg / hitBaseDmg).toFixed(3)}` : "",
    );
    drawLink(
      linkBetween(nodeCritBase, 0, 1, nodeCritDmg, 0, 1),
      critBaseDmg > 0 ? `x${(critStdDmg / critBaseDmg).toFixed(3)}` : "",
    );

    drawNode(nodeHitDmg, `${shortNumber(hitStdDmg)}`, `hit std dmg`);
    drawNode(nodeCritDmg, `${shortNumber(critStdDmg)}`, `crit std dmg`);

    if (stdDamage > 0) {
      drawLink(linkBetween(nodeHitDmg, 0, 1, nodeStdDmg, 0, hitStdDmg / stdDamage), "");
      drawLink(linkBetween(nodeCritDmg, 0, 1, nodeStdDmg, hitStdDmg / stdDamage, 1), "");
    }

    drawNode(nodeStdDmg, `${shortNumber(stdDamage)}`, `std dmg`);
    drawNode(nodeIsoDmg, `${shortNumber(isoDamage)}`, `iso dmg`);
    drawNode(nodePolDmg, `${shortNumber(polaronDamage)}`, `polaron dmg`);
    drawNode(nodeInfDmg, `${shortNumber(infusionDamage)}`, `infusion dmg`);

    if (stdDamage > 0) {
      drawLink(
        linkBetween(nodeStdDmg, 0, stdMitigated / stdDamage, nodeStdMit, 0, 1),
        percent(stdMitigated / stdDamage),
      );
      drawLink(
        linkBetween(nodeStdDmg, stdMitigated / stdDamage, 1, nodeStdNonMit, 0, 1),
        percent(1 - stdMitigated / stdDamage),
      );
    }
    // For every damage type the mitigated part is the top segment of the source
    // node, so the links to the mitigated endpoints (top of the x=1000 column)
    // do not cross the links to the non-mitigated nodes below.
    if (isoDamage > 0)
      drawLink(
        linkBetween(nodeIsoDmg, 0, isoMitigated / isoDamage, nodeIsoMit, 0, 1),
        percent(isoMitigated / isoDamage),
      );
    if (isoDamage > 0)
      drawLink(
        linkBetween(nodeIsoDmg, isoMitigated / isoDamage, 1, nodeIsoNonMit, 0, 1),
        percent(1 - isoMitigated / isoDamage),
      );
    if (polaronDamage > 0)
      drawLink(
        linkBetween(
          nodePolDmg,
          0,
          polaronMitigated / polaronDamage,
          nodePolMit,
          0,
          1,
        ),
        percent(polaronMitigated / polaronDamage),
      );
    if (polaronDamage > 0)
      drawLink(
        linkBetween(
          nodePolDmg,
          polaronMitigated / polaronDamage,
          1,
          nodePolNonMit,
          0,
          1,
        ),
        percent(1 - polaronMitigated / polaronDamage),
      );
    if (infusionDamage > 0)
      drawLink(
        linkBetween(
          nodeInfDmg,
          0,
          infusionMitigated / infusionDamage,
          nodeInfMit,
          0,
          1,
        ),
        percent(infusionMitigated / infusionDamage),
      );
    if (infusionDamage > 0)
      drawLink(
        linkBetween(
          nodeInfDmg,
          infusionMitigated / infusionDamage,
          1,
          nodeInfNonMit,
          0,
          1,
        ),
        percent(1 - infusionMitigated / infusionDamage),
      );

    drawNode(nodeStdMit, `${shortNumber(stdMitigated)}`, `std mitigated`);
    drawNode(nodeStdNonMit, `${shortNumber(stdNonMitigated)}`, `non mitigated`);
    if (isoDamage > 0)
      drawNode(nodeIsoNonMit, `${shortNumber(isoNonMitigated)}`, `non mitigated`);
    if (isoDamage > 0) drawNode(nodeIsoMit, `${shortNumber(isoMitigated)}`, `iso mitigated`);
    if (polaronDamage > 0)
      drawNode(nodePolNonMit, `${shortNumber(polaronNonMitigated)}`, `non mitigated`);
    if (polaronDamage > 0)
      drawNode(nodePolMit, `${shortNumber(polaronMitigated)}`, `polaron mitigated`);
    if (infusionDamage > 0)
      drawNode(nodeInfNonMit, `${shortNumber(infusionNonMitigated)}`, `non mitigated`);
    if (infusionDamage > 0)
      drawNode(nodeInfMit, `${shortNumber(infusionMitigated)}`, `infusion mitigated`);

    // All non-mitigated parts flow into the total, as proportional segments
    if (nonMitigated > 0) {
      const f1 = stdNonMitigated / nonMitigated;
      const f2 = f1 + isoNonMitigated / nonMitigated;
      const f3 = f2 + polaronNonMitigated / nonMitigated;
      drawLink(linkBetween(nodeStdNonMit, 0, 1, nodeNonMit, 0, f1), "");
      if (isoNonMitigated > 0)
        drawLink(linkBetween(nodeIsoNonMit, 0, 1, nodeNonMit, f1, f2), "");
      if (polaronNonMitigated > 0)
        drawLink(linkBetween(nodePolNonMit, 0, 1, nodeNonMit, f2, f3), "");
      if (infusionNonMitigated > 0)
        drawLink(linkBetween(nodeInfNonMit, 0, 1, nodeNonMit, f3, 1), "");
    }

    drawNode(nodeNonMit, `${shortNumber(nonMitigated)}`, `non mitigated`);

    if (nonMitigated > 0) {
      const nonMitigatedRM = shpDamage / nonMitigated;
      drawLink(
        linkBetween(nodeNonMit, 0, nonMitigatedRM, nodeShp, 0, 1),
        percent(shpDamage / nonMitigated),
      );
      drawLink(
        linkBetween(nodeNonMit, nonMitigatedRM, 1, nodeHhp, 0, 1),
        percent(hhpDamage / nonMitigated),
      );
    }

    drawNode(nodeShp, `${shortNumber(shpDamage)}`, `shp dmg`);
    drawNode(nodeHhp, `${shortNumber(hhpDamage)}`, `hhp dmg`);

    // Draw links first, then nodes, so link areas never cover the nodes
    pendingLinks.forEach((draw) => draw());
    pendingNodes.forEach((draw) => draw());
  }, [currentShip]);

  return (
    <div>
      <FormControl fullWidth>
        <InputLabel id="damage-graph-ship-label">Ship</InputLabel>
        <Select
          labelId="damage-graph-ship-label"
          id="damage-graph-ship-select"
          value={"" + currentShip.shipId}
          label={currentShip.displayName}
          onChange={(event: SelectChangeEvent) =>
            setCurrentShip(ships.find((s) => "" + s.shipId === event.target.value)!)
          }
        >
          {ships.map((ship) => (
            <MenuItem value={"" + ship.shipId} key={ship.shipId}>
              {ship.displayName}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <svg ref={svgRef}></svg>
    </div>
  );
};
